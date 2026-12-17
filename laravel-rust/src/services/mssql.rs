use std::future::Future;

use bb8::{ManageConnection, Pool};
use laravel::config::Section;
use tiberius::{AuthMethod, Client, Config, EncryptionLevel, error::Error as TiberiusError};
use tokio::net::TcpStream;
use tokio_util::compat::{Compat, TokioAsyncWriteCompatExt};
use url::Url;

#[derive(Debug, Clone, Section)]
pub struct MssqlConfig {
    #[env("MSSQL_URL")]
    pub url: Option<String>,
    #[env("MSSQL_POOL_MAX", default = 20)]
    pub pool_max: u32,
}

pub struct MssqlConn {
    pub client: Client<Compat<TcpStream>>,
    pub broken: bool,
}

pub struct MssqlConnectionManager {
    config: Config,
}

impl MssqlConnectionManager {
    pub fn from_url(dsn: &str) -> Result<Self, String> {
        let parsed = Url::parse(dsn).map_err(|e| format!("invalid MSSQL_URL: {e}"))?;
        let host = parsed.host_str().ok_or_else(|| "MSSQL_URL missing host".to_owned())?;
        let port = parsed.port().unwrap_or(1433);
        let user = decode_percent(parsed.username());
        let pass = parsed.password().map(decode_percent).unwrap_or_default();

        let mut config = Config::new();
        config.host(host);
        config.port(port);
        config.authentication(AuthMethod::sql_server(user, pass));
        config.encryption(EncryptionLevel::NotSupported);

        for (key, value) in parsed.query_pairs() {
            match key.to_ascii_lowercase().as_str() {
                "database" => {
                    config.database(value.as_ref());
                }
                "encrypt" => match value.to_ascii_lowercase().as_str() {
                    "disable" | "false" | "no" | "0" => {
                        config.encryption(EncryptionLevel::NotSupported);
                    }
                    "true" | "yes" | "1" | "mandatory" => {
                        config.encryption(EncryptionLevel::Required);
                        config.trust_cert();
                    }
                    _ => {}
                },
                _ => {}
            }
        }

        Ok(Self { config })
    }
}

impl ManageConnection for MssqlConnectionManager {
    type Connection = MssqlConn;
    type Error = TiberiusError;

    fn connect(&self) -> impl Future<Output = Result<Self::Connection, Self::Error>> + Send {
        let config = self.config.clone();
        async move {
            let tcp = TcpStream::connect(config.get_addr()).await?;
            tcp.set_nodelay(true)?;
            let client = Client::connect(config, tcp.compat_write()).await?;
            Ok(MssqlConn {
                client,
                broken: false,
            })
        }
    }

    async fn is_valid(&self, conn: &mut Self::Connection) -> Result<(), Self::Error> {
        conn.client.simple_query("SELECT 1").await?.into_results().await?;
        Ok(())
    }

    fn has_broken(&self, conn: &mut Self::Connection) -> bool {
        conn.broken
    }
}

#[derive(Clone)]
pub struct MssqlPool {
    pool: Pool<MssqlConnectionManager>,
}

impl MssqlPool {
    pub async fn connect(dsn: &str, pool_max: u32, prewarm: bool) -> laravel::Result<Self> {
        let manager = MssqlConnectionManager::from_url(dsn)
            .map_err(|msg| laravel::abort_with(500, msg))?;
        let max_size = pool_max.max(1);
        let min_idle = if prewarm { Some(max_size) } else { Some(1) };

        let pool = Pool::builder()
            .max_size(max_size)
            .min_idle(min_idle)
            .test_on_check_out(false)
            .max_lifetime(None)
            .idle_timeout(None)
            .build(manager)
            .await
            .map_err(|e| laravel::abort_with(500, format!("mssql pool init failed: {e}")))?;

        Ok(Self { pool })
    }

    pub async fn get(&self) -> Result<bb8::PooledConnection<'_, MssqlConnectionManager>, TiberiusError> {
        self.pool.get().await.map_err(|e| match e {
            bb8::RunError::User(err) => err,
            bb8::RunError::TimedOut => TiberiusError::Io {
                kind: std::io::ErrorKind::TimedOut,
                message: "mssql pool checkout timed out".to_owned(),
            },
        })
    }
}

fn decode_percent(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let (Some(hi), Some(lo)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2]))
        {
            out.push((hi << 4) | lo);
            i += 3;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}
