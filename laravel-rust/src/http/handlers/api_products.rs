use laravel::http::{Created, NoContent};
use laravel::prelude::*;
use laravel::validation::{InvalidInput, Sometimes, invalid};
use serde::Serialize;

use crate::models::product::{
    Product, ProductCreate, ProductError, ProductPatch, create_product, delete_product, find_product,
    is_valid_category, list_products, update_product,
};
use crate::services::MssqlPool;

#[derive(Serialize)]
pub struct ProductResponse {
    pub data: Product,
}

#[derive(Serialize)]
pub struct ProductListResponse {
    pub data: Vec<Product>,
    pub next_after_id: Option<i64>,
}

#[laravel::input]
#[validate(anyone)]
pub struct StoreProduct {
    #[validate(bail, required, max_length(32), regex(r"\A[A-Z0-9-]+\z"))]
    pub sku: String,
    #[validate(bail, required, max_length(120))]
    pub name: String,
    #[validate(
        bail,
        required,
        one_of([
            "books",
            "electronics",
            "fashion",
            "food",
            "garden",
            "health",
            "home",
            "sports",
            "toys",
            "automotive"
        ])
    )]
    pub category: String,
    #[validate(bail, required, regex(r"\A\d{1,10}(\.\d{1,2})?\z"))]
    pub price: String,
    #[validate(bail, required, min_value(0), max_value(1000000))]
    pub stock: i32,
}

#[laravel::input]
#[validate(anyone)]
pub struct UpdateProduct {
    #[validate(bail, required, max_length(32), regex(r"\A[A-Z0-9-]+\z"))]
    pub sku: Sometimes<String>,
    #[validate(bail, required, max_length(120))]
    pub name: Sometimes<String>,
    #[validate(
        bail,
        required,
        one_of([
            "books",
            "electronics",
            "fashion",
            "food",
            "garden",
            "health",
            "home",
            "sports",
            "toys",
            "automotive"
        ])
    )]
    pub category: Sometimes<String>,
    #[validate(bail, required, regex(r"\A\d{1,10}(\.\d{1,2})?\z"))]
    pub price: Sometimes<String>,
    #[validate(bail, required, min_value(0), max_value(1000000))]
    pub stock: Sometimes<i32>,
}

pub async fn index(
    pool: Inject<MssqlPool>,
    request: Request,
) -> laravel::Result<Json<ProductListResponse>> {
    let mut errors = InvalidInput::new();
    let mut limit: usize = 50;
    let mut after_id: i64 = 0;
    let mut category: Option<String> = None;

    if let Some(raw_query) = request.uri().query() {
        for (key, value) in url::form_urlencoded::parse(raw_query.as_bytes()) {
            match key.as_ref() {
                "limit" => {
                    let trimmed = value.trim();
                    match trimmed.parse::<usize>() {
                        Ok(parsed) if (1..=50).contains(&parsed) => limit = parsed,
                        _ => {
                            errors.add("limit", "The limit field must be between 1 and 50.");
                        }
                    }
                }
                "after_id" => {
                    let trimmed = value.trim();
                    match trimmed.parse::<i64>() {
                        Ok(parsed) if parsed >= 0 => after_id = parsed,
                        _ => {
                            errors.add("after_id", "The after_id field must be at least 0.");
                        }
                    }
                }
                "category" => {
                    let trimmed = value.trim();
                    if !trimmed.is_empty() {
                        if is_valid_category(trimmed) {
                            category = Some(trimmed.to_owned());
                        } else {
                            errors.add("category", "The selected category is invalid.");
                        }
                    }
                }
                _ => {}
            }
        }
    }

    if !errors.is_empty() {
        return Err(errors.into());
    }

    let (data, next_after_id) = list_products(&pool, after_id, limit, category.as_deref())
        .await
        .map_err(map_product_error)?;

    Ok(Json(ProductListResponse {
        data,
        next_after_id,
    }))
}

pub async fn show(
    pool: Inject<MssqlPool>,
    Params(raw_id): Params<String>,
) -> laravel::Result<Json<ProductResponse>> {
    let id = parse_product_id(&raw_id)?;
    let product = find_product(&pool, id).await.map_err(map_product_error)?;
    Ok(Json(ProductResponse { data: product }))
}

pub async fn store(
    pool: Inject<MssqlPool>,
    Valid(form): Valid<StoreProduct>,
) -> laravel::Result<Created<ProductResponse>> {
    let product = create_product(
        &pool,
        ProductCreate {
            sku: &form.sku,
            name: &form.name,
            category: &form.category,
            price: &form.price,
            stock: form.stock,
        },
    )
    .await
    .map_err(map_product_error)?;

    Ok(Created(ProductResponse { data: product }))
}

pub async fn update(
    pool: Inject<MssqlPool>,
    Params(raw_id): Params<String>,
    Valid(form): Valid<UpdateProduct>,
) -> laravel::Result<Json<ProductResponse>> {
    let id = parse_product_id(&raw_id)?;

    if form.sku.is_missing()
        && form.name.is_missing()
        && form.category.is_missing()
        && form.price.is_missing()
        && form.stock.is_missing()
    {
        invalid!(body => "At least one field must be provided.");
    }

    let product = update_product(
        &pool,
        id,
        ProductPatch {
            sku: form.sku.present().map(String::as_str),
            name: form.name.present().map(String::as_str),
            category: form.category.present().map(String::as_str),
            price: form.price.present().map(String::as_str),
            stock: form.stock.present().copied(),
        },
    )
    .await
    .map_err(map_product_error)?;

    Ok(Json(ProductResponse { data: product }))
}

pub async fn destroy(
    pool: Inject<MssqlPool>,
    Params(raw_id): Params<String>,
) -> laravel::Result<NoContent> {
    let id = parse_product_id(&raw_id)?;
    delete_product(&pool, id).await.map_err(map_product_error)?;
    Ok(NoContent)
}

fn parse_product_id(raw: &str) -> laravel::Result<i64> {
    match raw.parse::<i64>() {
        Ok(id) if id > 0 => Ok(id),
        _ => Err(laravel::abort_with(404, "Product not found.")),
    }
}

fn map_product_error(err: ProductError) -> laravel::Error {
    match err {
        ProductError::NotFound => laravel::abort_with(404, "Product not found."),
        ProductError::DuplicateSku => {
            InvalidInput::new()
                .with("sku", "The sku has already been taken.")
                .into()
        }
        ProductError::Db(msg) => laravel::abort_with(500, msg),
    }
}
