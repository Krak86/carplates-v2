//! Speech-to-text over HTTP around the vendored `tinyasr`. Audio and recognised text are never stored or logged.

mod wav;

use std::io::{Read, Write};
use std::sync::Arc;

use axum::extract::{DefaultBodyLimit, Query, State};
use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router, body::Bytes};
use serde::Deserialize;
use serde_json::{Value, json};
use tinyasr::{DEFAULT_BEAM, Models, Transcription};

const PORT: u16 = 8089;
/// 30 s of 16 kHz mono 16-bit audio is 960 000 bytes; the rest is room for the WAV header and a late stop.
const MAX_BODY: usize = 1_100_000;
const LANGS: [&str; 3] = ["uk", "ru", "en"];

#[derive(Deserialize)]
struct Params {
    lang: String,
}

type Failure = (StatusCode, Json<Value>);

fn failure(status: StatusCode, message: &str) -> Failure {
    (status, Json(json!({ "error": message })))
}

fn recognise(models: &Models, lang: &str, pcm: &[f32]) -> Result<String, String> {
    let mut job = Transcription::new(models, lang, DEFAULT_BEAM)?;
    job.push(pcm);
    job.finish();
    let mut text = String::new();
    for word in job.flatten() {
        if !text.is_empty() && !word.join {
            text.push(' ');
        }
        text.push_str(&word.text);
    }
    Ok(text)
}

async fn transcribe(
    State(models): State<Arc<Models>>,
    Query(params): Query<Params>,
    body: Bytes,
) -> Result<Json<Value>, Failure> {
    if !LANGS.contains(&params.lang.as_str()) {
        return Err(failure(StatusCode::BAD_REQUEST, "lang must be uk, ru or en"));
    }
    let pcm = wav::parse(&body).map_err(|e| failure(StatusCode::BAD_REQUEST, e))?;
    let text = tokio::task::spawn_blocking(move || recognise(&models, &params.lang, &pcm))
        .await
        .ok()
        .and_then(Result::ok)
        .ok_or_else(|| failure(StatusCode::INTERNAL_SERVER_ERROR, "recognition failed"))?;
    Ok(Json(json!({ "text": text })))
}

/// `carsua-asr healthcheck`: the runtime image has no curl.
fn healthcheck() -> std::io::Result<bool> {
    let mut stream = std::net::TcpStream::connect(("127.0.0.1", PORT))?;
    stream.set_read_timeout(Some(std::time::Duration::from_secs(3)))?;
    stream.write_all(b"GET /healthz HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")?;
    let mut reply = String::new();
    stream.read_to_string(&mut reply)?;
    Ok(reply.starts_with("HTTP/1.1 200"))
}

/// Docker stops a container with SIGTERM, which a process with PID 1 ignores unless it listens.
async fn stop_signal() {
    let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        .expect("cannot listen for SIGTERM");
    tokio::select! {
        _ = term.recv() => {}
        _ = tokio::signal::ctrl_c() => {}
    }
}

#[tokio::main]
async fn main() {
    if std::env::args().nth(1).as_deref() == Some("healthcheck") {
        std::process::exit(if healthcheck().unwrap_or(false) { 0 } else { 1 });
    }
    let dir = std::env::var("ASR_MODEL_DIR").unwrap_or_else(|_| "models".into());
    let mut models = Models::load_file(format!("{dir}/en-ru-uk.tzf"), format!("{dir}/silero_vad.onnx"))
        .expect("cannot load the models");
    // Threads for the bigger steps of one request. One pool, shared by all requests.
    models.set_threads(std::env::var("ASR_THREADS").ok().and_then(|v| v.parse().ok()).unwrap_or(1));
    let app = Router::new()
        .route("/healthz", get(|| async { "ok" }))
        .route("/transcribe", post(transcribe))
        .layer(DefaultBodyLimit::max(MAX_BODY))
        .with_state(Arc::new(models));
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", PORT))
        .await
        .expect("cannot bind the port");
    println!("asr listening on :{PORT}");
    axum::serve(listener, app)
        .with_graceful_shutdown(stop_signal())
        .await
        .expect("server failed");
}
