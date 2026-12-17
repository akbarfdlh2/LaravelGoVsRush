use laravel::prelude::*;

use crate::http::handlers::{products, welcome};

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);

    route.get("/products", products::index);
    route.get("/products/create", products::create);
    route.post("/products", products::store);
    route.get("/products/{id}", products::show);
    route.get("/products/{id}/edit", products::edit);
    route.patch("/products/{id}", products::update);
    route.delete("/products/{id}", products::destroy);

    route.fallback(async || laravel::abort(404));
}
