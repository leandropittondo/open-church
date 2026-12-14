//! Phone remote: a small HTTP server on the local network. It needs no internet, only the
//! same Wi-Fi as the computer. The phone polls the state and posts commands; commands go to
//! the main window as the `remote-command` event.

use std::io::Read;
use std::sync::{Arc, Mutex};
use std::thread;

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tiny_http::{Header, Method, Response, Server};

const PAGE: &str = include_str!("../remote/index.html");
const PORTS: [u16; 5] = [7420, 7421, 7422, 7423, 7424];

#[derive(Default)]
pub struct Remote {
    inner: Arc<Mutex<Inner>>,
}

#[derive(Default)]
struct Inner {
    token: String,
    state: String,
    port: Option<u16>,
}

#[derive(Serialize)]
pub struct RemoteInfo {
    url: Option<String>,
    port: Option<u16>,
}

/// Starts the server once. Later calls only return the address.
#[tauri::command]
pub fn start_remote(app: AppHandle, remote: State<Remote>, token: String) -> RemoteInfo {
    let mut inner = remote.inner.lock().unwrap();
    inner.token = token;
    if inner.port.is_none() {
        for port in PORTS {
            if let Ok(server) = Server::http(("0.0.0.0", port)) {
                inner.port = Some(port);
                let shared = remote.inner.clone();
                let app = app.clone();
                thread::spawn(move || serve(server, shared, app));
                break;
            }
        }
    }
    info(&inner)
}

#[tauri::command]
pub fn set_remote_state(remote: State<Remote>, state: String) {
    remote.inner.lock().unwrap().state = state;
}

fn info(inner: &Inner) -> RemoteInfo {
    let ip = local_ip_address::local_ip().ok();
    let url = match (ip, inner.port) {
        (Some(ip), Some(port)) => Some(format!("http://{ip}:{port}/?t={}", inner.token)),
        _ => None,
    };
    RemoteInfo { url, port: inner.port }
}

fn serve(server: Server, shared: Arc<Mutex<Inner>>, app: AppHandle) {
    for mut request in server.incoming_requests() {
        let url = request.url().to_string();
        let (path, query) = url.split_once('?').unwrap_or((&url, ""));
        let token_ok = {
            let inner = shared.lock().unwrap();
            query
                .split('&')
                .any(|pair| pair == format!("t={}", inner.token))
        };

        let response = match (request.method(), path) {
            (Method::Get, "/") => html(PAGE),
            _ if !token_ok => text(403, "Código inválido. Escaneie o QR code de novo."),
            (Method::Get, "/api/state") => {
                let state = shared.lock().unwrap().state.clone();
                json(if state.is_empty() { "{}".into() } else { state })
            }
            (Method::Post, "/api/command") => {
                let mut body = String::new();
                let _ = request.as_reader().take(16 * 1024).read_to_string(&mut body);
                match serde_json::from_str::<serde_json::Value>(&body) {
                    Ok(command) => {
                        let _ = app.emit_to("main", "remote-command", command);
                        json("{\"ok\":true}".into())
                    }
                    Err(_) => text(400, "bad request"),
                }
            }
            _ => text(404, "not found"),
        };
        let _ = request.respond(response);
    }
}

fn header(value: &str) -> Header {
    Header::from_bytes("Content-Type", value).unwrap()
}

fn html(body: &str) -> Response<std::io::Cursor<Vec<u8>>> {
    Response::from_string(body).with_header(header("text/html; charset=utf-8"))
}

fn json(body: String) -> Response<std::io::Cursor<Vec<u8>>> {
    Response::from_string(body)
        .with_header(header("application/json"))
        .with_header(Header::from_bytes("Cache-Control", "no-store").unwrap())
}

fn text(status: u16, body: &str) -> Response<std::io::Cursor<Vec<u8>>> {
    Response::from_string(body)
        .with_status_code(status)
        .with_header(header("text/plain; charset=utf-8"))
}
