//! Signing in through the web browser. The browser comes back with a one-time code that only this copy of the app can
//! use, because only it holds the verifier behind the challenge it sent.

use crate::{Error, MAX_ANSWER, agent, damaged, failed};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::io::Read;
use url::Url;

/// A sign-in waiting for the browser.
pub struct SignIn {
    verifier: String,
    state: String,
}

fn random<const N: usize>() -> String {
    let mut b = [0; N];
    getrandom::fill(&mut b).expect("the system has no random numbers");
    URL_SAFE_NO_PAD.encode(b)
}

pub fn hex_sha(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

impl SignIn {
    /// Also gives the page to open in the browser; `page` is CaveCAD's sign-in page.
    pub fn begin(page: &str) -> (Self, String) {
        let s = Self {
            verifier: random::<32>(),
            state: random::<16>(),
        };
        let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(&s.verifier));
        // both are letters, digits, - and _, so need no escaping
        let url = format!("{page}?desktop=studio&challenge={challenge}&state={}", s.state);
        (s, url)
    }

    /// The code in a `cavestudio://auth` link, if the link answers this sign-in and no other.
    pub fn code(&self, link: &str) -> Option<String> {
        let u = Url::parse(link).ok()?;
        let get = |k: &str| u.query_pairs().find(|(n, _)| n == k).map(|(_, v)| v.into_owned());
        let ours = u.scheme() == "cavestudio" && u.host_str() == Some("auth") && get("state")? == self.state;
        ours.then(|| get("code"))?
    }

    /// Swaps the code for the token that signs this computer in.
    pub fn finish(self, base: &str, code: &str) -> Result<String, Error> {
        #[derive(Deserialize)]
        struct Answer {
            token: String,
        }
        let body = serde_json::json!({ "code": code, "verifier": self.verifier }).to_string();
        let url = format!("{}/api/studio-token", base.trim_end_matches('/'));
        let res = agent()
            .post(url)
            .header("Content-Type", "application/json")
            .send(body)
            .map_err(|e| match e {
                ureq::Error::StatusCode(400) => Error::SignedOut,
                e => failed(e),
            })?;
        let a: Answer = serde_json::from_reader(res.into_body().into_reader().take(MAX_ANSWER)).map_err(damaged)?;
        Ok(a.token)
    }
}

#[test]
fn only_the_answer_to_this_sign_in_counts() {
    let (s, page) = SignIn::begin("https://example.test/signin");
    assert!(page.contains(&s.state) && !page.contains(&s.verifier));
    let ok = format!("cavestudio://auth?code=abc&state={}", s.state);
    assert_eq!(s.code(&ok).as_deref(), Some("abc"));
    let state = &s.state;
    for bad in [
        "cavestudio://auth?code=abc&state=other".into(),
        "cavestudio://auth?code=abc".into(),
        format!("cavestudio://auth?state={state}"),
        format!("cavestudio://elsewhere?code=abc&state={state}"),
        format!("cavecad://auth?code=abc&state={state}"),
        "nonsense".into(),
    ] {
        assert_eq!(s.code(&bad), None, "{bad}");
    }
}
