//! The bridge to the program's window, when the program hosts the server (PLAN, merge-back step 3).
//!
//! The server knows no window and no Tauri: the program hands it a [`Bridge`] built on a function
//! that delivers a request to the page (a Tauri event in the program), and the page answers
//! through one command that calls [`Bridge::answer`]. Each request carries an id; an answer to an
//! id nobody waits for is dropped, and a request the page does not answer in time is refused.
//! What the page answers is the page's own state (names of cells and plugins among it, so data).

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::Value;
use tokio::sync::oneshot;

/// Delivers one request to the page: its id, the operation (`state`, `navigate`) and its
/// arguments. An error means the request never left (no window).
pub type Send = Box<dyn Fn(u64, &str, &Value) -> Result<(), String> + std::marker::Send + Sync>;

/// The largest answer the page may give, in bytes of JSON (a picture comes as base64 PNG).
pub const ANSWER_MAX: usize = 16 * 1024 * 1024;

pub struct Bridge {
    send: Send,
    next: AtomicU64,
    waiting: Mutex<HashMap<u64, oneshot::Sender<Result<Value, String>>>>,
    wait: Duration,
}

impl Bridge {
    /// A bridge whose requests `send` delivers, each waited for at most `wait`.
    pub fn new(send: Send, wait: Duration) -> Arc<Self> {
        Arc::new(Self { send, next: AtomicU64::new(1), waiting: Mutex::new(HashMap::new()), wait })
    }

    /// Asks the page `op` and waits for its answer, as long as the bridge was made to wait.
    pub async fn ask(&self, op: &str, args: Value) -> Result<Value, String> {
        self.ask_within(op, args, self.wait).await
    }

    /// [`Self::ask`], waiting up to `wait` (a picture that loads a cell first takes longer).
    pub async fn ask_within(&self, op: &str, args: Value, wait: Duration) -> Result<Value, String> {
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = oneshot::channel();
        self.waiting.lock().map_err(|_| "the bridge to the window failed".to_string())?.insert(id, tx);
        if let Err(e) = (self.send)(id, op, &args) {
            self.forget(id);
            return Err(format!("the program's window could not be asked: {e}"));
        }
        match tokio::time::timeout(wait, rx).await {
            Ok(Ok(answer)) => answer,
            Ok(Err(_)) => Err("the program's window went away before it answered".into()),
            Err(_) => {
                self.forget(id);
                Err(format!(
                    "the program's window did not answer within {} seconds (is the program still open, and done loading?)",
                    wait.as_secs()
                ))
            }
        }
    }

    /// The page's answer to request `id`: its JSON, or the reason it refused. False when
    /// nobody waits for `id` (answered already, timed out, or made up). An answer longer than
    /// [`ANSWER_MAX`] or not JSON is turned into a refusal.
    pub fn answer(&self, id: u64, ok: bool, text: &str) -> bool {
        let Some(tx) = self.waiting.lock().ok().and_then(|mut w| w.remove(&id)) else { return false };
        let answer = if text.len() > ANSWER_MAX {
            Err(format!("the window's answer was too long ({} bytes)", text.len()))
        } else if ok {
            serde_json::from_str(text).map_err(|e| format!("the window's answer was not JSON: {e}"))
        } else {
            Err(text.chars().take(500).collect())
        };
        tx.send(answer).is_ok()
    }

    fn forget(&self, id: u64) {
        if let Ok(mut w) = self.waiting.lock() {
            w.remove(&id);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    type Asked = Arc<Mutex<Vec<(u64, String, Value)>>>;

    fn echo() -> (Arc<Bridge>, Asked) {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let s = seen.clone();
        let b = Bridge::new(
            Box::new(move |id, op, args| {
                s.lock().unwrap().push((id, op.to_string(), args.clone()));
                Ok(())
            }),
            Duration::from_millis(300),
        );
        (b, seen)
    }

    #[tokio::test]
    async fn an_answer_reaches_the_one_who_asked() {
        let (b, seen) = echo();
        let b2 = b.clone();
        let ask = tokio::spawn(async move { b2.ask("state", json!({})).await });
        let id = loop {
            if let Some((id, op, _)) = seen.lock().unwrap().first().cloned() {
                assert_eq!(op, "state");
                break id;
            }
            tokio::task::yield_now().await;
        };
        assert!(!b.answer(id + 99, true, "{}"), "an id nobody waits for");
        assert!(b.answer(id, true, r#"{"page":"Tools"}"#));
        assert_eq!(ask.await.unwrap().unwrap()["page"], "Tools");
        assert!(!b.answer(id, true, "{}"), "answered once only");
    }

    #[tokio::test]
    async fn a_refusal_a_silence_and_a_closed_window() {
        let (b, seen) = echo();
        let b2 = b.clone();
        let ask = tokio::spawn(async move { b2.ask("navigate", json!({"page":"Nowhere"})).await });
        let id = loop {
            if let Some((id, ..)) = seen.lock().unwrap().first().cloned() {
                break id;
            }
            tokio::task::yield_now().await;
        };
        b.answer(id, false, "no such page");
        assert_eq!(ask.await.unwrap().unwrap_err(), "no such page");
        let e = b.ask("state", json!({})).await.unwrap_err();
        assert!(e.contains("did not answer"), "{e}");
        assert!(b.waiting.lock().unwrap().is_empty());
        let shut = Bridge::new(Box::new(|_, _, _| Err("no window".into())), Duration::from_millis(50));
        assert!(shut.ask("state", json!({})).await.unwrap_err().contains("no window"));
    }

    #[tokio::test]
    async fn a_long_or_broken_answer_is_refused() {
        let (b, seen) = echo();
        for (text, want) in [(format!("\"{}\"", "x".repeat(ANSWER_MAX)), "too long"), ("{nope".to_string(), "not JSON")] {
            let b2 = b.clone();
            let ask = tokio::spawn(async move { b2.ask("state", json!({})).await });
            let id = loop {
                if let Some((id, ..)) = seen.lock().unwrap().pop() {
                    break id;
                }
                tokio::task::yield_now().await;
            };
            b.answer(id, true, &text);
            assert!(ask.await.unwrap().unwrap_err().contains(want));
        }
    }
}
