//! Ablage der Bluesky-Sitzung im Betriebssystem-Tresor.
//!
//! Gespeichert wird nur, was für eine Wiederanmeldung nötig ist: Server, DID,
//! Handle und der Refresh-Token. Das App-Passwort verlässt nie das Login-Formular.
//! Unter Windows landet der Eintrag im Anmeldeinformations-Manager, unter Linux
//! im Secret Service der Desktop-Umgebung (GNOME Schlüsselbund, KWallet, KeePassXC).
//! Er ist damit jeweils an das Benutzerkonto gebunden.

use serde::{Deserialize, Serialize};

const SERVICE: &str = "de.kolkrabeofdoom.cthulhu";
const ACCOUNT: &str = "bluesky-session";
// Windows begrenzt Anmeldeinformationen auf 2560 Byte; die Grenze gilt überall,
// damit sich die Plattformen gleich verhalten.
const MAX_BYTES: usize = 2400;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredSession {
    pub server_url: String,
    pub did: String,
    pub handle: String,
    pub refresh_jwt: String,
}

impl StoredSession {
    pub fn validate(&self) -> Result<(), String> {
        let server_ok = self.server_url.starts_with("https://")
            || self.server_url.starts_with("http://localhost")
            || self.server_url.starts_with("http://127.0.0.1");
        if !server_ok {
            return Err("Ungültige Serveradresse.".into());
        }
        if !self.did.starts_with("did:") || self.did.len() > 256 {
            return Err("Ungültige DID.".into());
        }
        if self.handle.is_empty() || self.handle.len() > 256 {
            return Err("Ungültiges Handle.".into());
        }
        if self.refresh_jwt.is_empty() || self.refresh_jwt.chars().any(char::is_whitespace) {
            return Err("Ungültiger Refresh-Token.".into());
        }
        Ok(())
    }

    pub fn encode(&self) -> Result<String, String> {
        self.validate()?;
        let raw = serde_json::to_string(self).map_err(|e| e.to_string())?;
        if raw.len() > MAX_BYTES {
            return Err("Sitzungsdaten sind zu groß für den Tresor des Betriebssystems.".into());
        }
        Ok(raw)
    }

    pub fn decode(raw: &str) -> Option<Self> {
        let session: Self = serde_json::from_str(raw).ok()?;
        session.validate().ok()?;
        Some(session)
    }
}

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| e.to_string())
}

pub fn load() -> Result<Option<StoredSession>, String> {
    match entry()?.get_password() {
        Ok(raw) => match StoredSession::decode(&raw) {
            Some(session) => Ok(Some(session)),
            None => {
                // Beschädigter Eintrag: entfernen statt ständig erneut zu scheitern.
                let _ = clear();
                Ok(None)
            }
        },
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

pub fn save(session: &StoredSession) -> Result<(), String> {
    let raw = session.encode()?;
    entry()?.set_password(&raw).map_err(|e| e.to_string())
}

pub fn clear() -> Result<(), String> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> StoredSession {
        StoredSession {
            server_url: "https://bsky.social".into(),
            did: "did:plc:abc123".into(),
            handle: "kolkrabe.bsky.social".into(),
            refresh_jwt: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.sig".into(),
        }
    }

    #[test]
    fn gueltige_sitzung_wird_kodiert_und_gelesen() {
        let raw = sample().encode().unwrap();
        assert_eq!(StoredSession::decode(&raw), Some(sample()));
        assert!(raw.contains("refreshJwt"));
    }

    #[test]
    fn fremde_schemata_werden_abgelehnt() {
        let mut s = sample();
        s.server_url = "javascript:alert(1)".into();
        assert!(s.encode().is_err());
        s.server_url = "http://evil.example".into();
        assert!(s.encode().is_err());
    }

    #[test]
    fn kaputte_oder_unvollstaendige_daten_ergeben_nichts() {
        assert_eq!(StoredSession::decode("nicht json"), None);
        assert_eq!(
            StoredSession::decode(
                r#"{"serverUrl":"https://x","did":"kein-did","handle":"h","refreshJwt":"t"}"#
            ),
            None
        );
    }

    #[test]
    fn zu_grosse_tokens_werden_abgelehnt() {
        let mut s = sample();
        s.refresh_jwt = "a".repeat(3000);
        assert!(s.encode().is_err());
    }
}
