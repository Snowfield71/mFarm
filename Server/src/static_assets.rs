use axum::{
    extract::Request,
    http::{
        header::{CACHE_CONTROL, LAST_MODIFIED},
        HeaderValue,
    },
    middleware::{from_fn, Next},
    response::Response,
    Router,
};
use sha2::{Digest, Sha256};
use std::{collections::HashMap, fs, path::Path, sync::Arc};
use tower_http::services::ServeDir;

// Index deployed bytes once. Never trust an arbitrary version sent by a client.
type Index = HashMap<String, (String, String)>;
fn index(root: &Path, dir: &Path, out: &mut Index) -> std::io::Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        if entry.file_type()?.is_dir() {
            index(root, &path, out)?;
        } else if entry.file_type()?.is_file() {
            let key = format!(
                "/{}",
                path.strip_prefix(root)
                    .unwrap()
                    .to_string_lossy()
                    .replace('\\', "/")
            );
            let modified = httpdate::fmt_http_date(entry.metadata()?.modified()?);
            let mut hash = Sha256::new();
            std::io::copy(&mut fs::File::open(path)?, &mut hash)?;
            out.insert(
                key,
                (
                    format!("v={}", hex::encode(&hash.finalize()[..12])),
                    modified,
                ),
            );
        }
    }
    Ok(())
}

async fn cache(req: Request, next: Next, index: Arc<Index>) -> Response {
    let stamp = index
        .get(req.uri().path())
        .filter(|(v, _)| req.uri().query() == Some(v.as_str()));
    let mut res = next.run(req).await;
    let policy = if !res.status().is_success() && res.status().as_u16() != 304 {
        "no-store"
    } else if stamp.is_some_and(|(_, time)| {
        res.headers()
            .get(LAST_MODIFIED)
            .is_some_and(|h| h == time.as_str())
    }) {
        "public, max-age=31536000, immutable"
    } else {
        "no-cache"
    };
    res.headers_mut()
        .insert(CACHE_CONTROL, HeaderValue::from_static(policy));
    res.headers_mut()
        .insert("timing-allow-origin", HeaderValue::from_static("*"));
    res
}

pub fn router<S: Clone + Send + Sync + 'static>(root: &Path) -> std::io::Result<Router<S>> {
    let mut files = HashMap::new();
    index(root, root, &mut files)?;
    let files = Arc::new(files);
    Ok(Router::new()
        .fallback_service(ServeDir::new(root))
        .layer(from_fn(move |req: Request, next: Next| {
            cache(req, next, files.clone())
        })))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn static_http() {
        let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        fs::create_dir(&root).unwrap();
        let file = root.join("sample.ogg");
        fs::write(&file, b"0123456789").unwrap();
        let app = Router::new().nest("/assets", router(&root).unwrap());
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!(
            "http://{}/assets/sample.ogg",
            listener.local_addr().unwrap()
        );
        let server = tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
        let client = reqwest::Client::new();
        let versioned = format!("{url}?v=84d89877f0d4041efb6bf91a");
        let r = client
            .get(&versioned)
            .header("Range", "bytes=2-5")
            .send()
            .await
            .unwrap();
        assert_eq!(r.status().as_u16(), 206);
        assert!(r.headers()["cache-control"]
            .to_str()
            .unwrap()
            .contains("immutable"));
        let date = r.headers()["last-modified"].clone();
        assert_eq!(r.bytes().await.unwrap().as_ref(), b"2345");
        let old = client.head(format!("{url}?v=old")).send().await.unwrap();
        assert_eq!(old.headers()["cache-control"], "no-cache");
        let hit = client
            .get(&url)
            .header("If-Modified-Since", date)
            .send()
            .await
            .unwrap();
        assert_eq!(hit.status().as_u16(), 304);
        let miss = client.get(format!("{url}.missing")).send().await.unwrap();
        assert_eq!(miss.headers()["cache-control"], "no-store");
        server.abort();
        fs::remove_file(file).unwrap();
        fs::remove_dir(root).unwrap();
    }
}
