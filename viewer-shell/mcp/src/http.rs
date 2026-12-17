//! Streamable HTTP (`--http`, the `http` feature): one warm server for several clients at once,
//! so the load order snapshot, the scans and the merge tasks are each read or run once for all of
//! them (Phase 4).
//!
//! It answers on a loopback address only (`127.0.0.1` or `::1`), at `/mcp`, to requests that carry
//! the bearer token; rmcp refuses a `Host` that is not a loopback name (DNS rebinding) and, here,
//! every request a browser sends (any `Origin`). Like stdio, it knows nothing of the tools:
//! `server::Wraithguard` is the same, cloned for each client so they share one cache.

use std::convert::Infallible;
use std::net::SocketAddr;
use std::sync::Arc;

use http_body_util::{BodyExt, Full, combinators::BoxBody};
use hyper::body::{Bytes, Incoming};
use hyper::service::service_fn;
use hyper::{Request, Response, StatusCode, header};
use hyper_util::rt::TokioIo;
use rmcp::transport::streamable_http_server::session::local::LocalSessionManager;
use rmcp::transport::streamable_http_server::{StreamableHttpServerConfig, StreamableHttpService};

use crate::server::Wraithguard;

/// Where clients send their requests.
pub(crate) const PATH: &str = "/mcp";

/// The shortest token `WRAITHGUARD_MCP_TOKEN` may hold.
pub(crate) const TOKEN_MIN: usize = 32;

/// `--http`'s address, which must be a loopback one: the server is for this machine's clients.
/// A bare port means `127.0.0.1:PORT`.
pub(crate) fn loopback(addr: &str) -> Result<SocketAddr, String> {
    let addr = addr.trim();
    let parsed: SocketAddr = match addr.parse::<u16>() {
        Ok(port) => SocketAddr::from(([127, 0, 0, 1], port)),
        Err(_) => addr.parse().map_err(|_| format!("--http {addr:?}: an address such as 127.0.0.1:8765, or a port"))?,
    };
    if parsed.ip().is_loopback() {
        Ok(parsed)
    } else {
        Err(format!("--http {addr}: only a loopback address (127.0.0.1 or [::1]); the server is for this machine's clients"))
    }
}

/// The token clients must send: `WRAITHGUARD_MCP_TOKEN` when it is set (at least
/// [`TOKEN_MIN`] characters), else a fresh one for this run.
pub(crate) fn token() -> Result<(String, bool), String> {
    match std::env::var("WRAITHGUARD_MCP_TOKEN") {
        Ok(t) if t.trim().len() >= TOKEN_MIN => Ok((t.trim().to_string(), false)),
        Ok(_) => Err(format!("WRAITHGUARD_MCP_TOKEN is shorter than {TOKEN_MIN} characters")),
        Err(_) => Ok((crate::write::fresh_token(), true)),
    }
}

/// Whether `Authorization` is `Bearer <token>`, compared in constant time.
fn authorized(headers: &header::HeaderMap, token: &str) -> bool {
    let Some(given) = headers.get(header::AUTHORIZATION).and_then(|v| v.to_str().ok()) else { return false };
    let Some(given) = given.strip_prefix("Bearer ").or_else(|| given.strip_prefix("bearer ")) else { return false };
    let (a, b) = (given.trim().as_bytes(), token.as_bytes());
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn plain(status: StatusCode, text: &str) -> Response<BoxBody<Bytes, Infallible>> {
    let mut r = Response::new(Full::new(Bytes::from(text.to_string())).boxed());
    *r.status_mut() = status;
    r.headers_mut().insert(header::CONTENT_TYPE, header::HeaderValue::from_static("text/plain; charset=utf-8"));
    r
}

type Service = StreamableHttpService<Wraithguard, LocalSessionManager>;

async fn answer(svc: Arc<Service>, token: Arc<str>, req: Request<Incoming>) -> Result<Response<BoxBody<Bytes, Infallible>>, Infallible> {
    if req.uri().path() != PATH {
        return Ok(plain(StatusCode::NOT_FOUND, "not found: the MCP endpoint is /mcp"));
    }
    if !authorized(req.headers(), &token) {
        let mut r = plain(StatusCode::UNAUTHORIZED, "the bearer token is missing or wrong");
        r.headers_mut().insert(header::WWW_AUTHENTICATE, header::HeaderValue::from_static("Bearer"));
        return Ok(r);
    }
    Ok(svc.handle(req).await)
}

/// Serves `server` at `http://addr/mcp` until Ctrl+C (or the process is stopped).
pub(crate) async fn serve(server: Wraithguard, addr: SocketAddr, token: String) -> std::process::ExitCode {
    // Any Origin is refused: a page in a browser is never a client of this server.
    let config = StreamableHttpServerConfig::default().enforce_origin_validation();
    let svc: Arc<Service> = Arc::new(StreamableHttpService::new(move || Ok(server.clone()), Arc::new(LocalSessionManager::default()), config));
    let token: Arc<str> = token.into();
    let listener = match tokio::net::TcpListener::bind(addr).await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("wraithguard-mcp: could not listen on {addr}: {e}");
            return std::process::ExitCode::FAILURE;
        }
    };
    let at = listener.local_addr().unwrap_or(addr);
    eprintln!("wraithguard-mcp: listening on http://{at}{PATH}");
    loop {
        let (stream, _) = tokio::select! {
            got = listener.accept() => match got {
                Ok(c) => c,
                Err(e) => {
                    eprintln!("wraithguard-mcp: a connection failed: {e}");
                    continue;
                }
            },
            _ = tokio::signal::ctrl_c() => {
                eprintln!("wraithguard-mcp: stopped");
                return std::process::ExitCode::SUCCESS;
            }
        };
        let (svc, token) = (svc.clone(), token.clone());
        tokio::spawn(async move {
            let service = service_fn(move |req| answer(svc.clone(), token.clone(), req));
            if let Err(e) = hyper::server::conn::http1::Builder::new().serve_connection(TokioIo::new(stream), service).await {
                eprintln!("wraithguard-mcp: a connection ended: {e}");
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_loopback_addresses_are_served() {
        assert_eq!(loopback("8765").unwrap(), "127.0.0.1:8765".parse().unwrap());
        assert!(loopback("127.0.0.1:0").is_ok());
        assert!(loopback("[::1]:8765").is_ok());
        assert!(loopback("0.0.0.0:8765").unwrap_err().contains("loopback"));
        assert!(loopback("192.168.1.5:8765").is_err());
        assert!(loopback("localhost:8765").is_err(), "a name is not parsed, so it cannot be resolved elsewhere");
    }

    #[test]
    fn the_token_is_checked_whole() {
        let mut h = header::HeaderMap::new();
        assert!(!authorized(&h, "secret-token"));
        h.insert(header::AUTHORIZATION, "Bearer secret-token".parse().unwrap());
        assert!(authorized(&h, "secret-token"));
        assert!(!authorized(&h, "secret-tokens"));
        h.insert(header::AUTHORIZATION, "Bearer secret-toke".parse().unwrap());
        assert!(!authorized(&h, "secret-token"));
        h.insert(header::AUTHORIZATION, "Basic secret-token".parse().unwrap());
        assert!(!authorized(&h, "secret-token"));
    }
}
