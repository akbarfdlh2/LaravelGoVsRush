use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::api_products;

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    route.get("/products", api_products::index);
    route.post("/products", api_products::store);
    route.get("/products/{id}", api_products::show);
    route.patch("/products/{id}", api_products::update);
    route.delete("/products/{id}", api_products::destroy);
}
