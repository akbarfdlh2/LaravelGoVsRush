use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::validation::{InvalidInput, invalid};

use crate::http::handlers::api_products::{StoreProduct, UpdateProduct};
use crate::models::product::{
    PRODUCT_CATEGORIES, ProductCreate, ProductError, ProductPatch, create_product, delete_product,
    find_product, is_valid_category, list_products, update_product,
};
use crate::services::MssqlPool;

pub async fn index(pool: Inject<MssqlPool>, request: Request) -> laravel::Result<Page> {
    let mut after_id: i64 = 0;
    let mut category = String::new();

    if let Some(raw_query) = request.uri().query() {
        for (key, value) in url::form_urlencoded::parse(raw_query.as_bytes()) {
            match key.as_ref() {
                "after_id" => {
                    if let Ok(parsed) = value.trim().parse::<i64>()
                        && parsed >= 0
                    {
                        after_id = parsed;
                    }
                }
                "category" => {
                    let trimmed = value.trim();
                    if is_valid_category(trimmed) {
                        category = trimmed.to_owned();
                    }
                }
                _ => {}
            }
        }
    }

    let cat_opt = if category.is_empty() {
        None
    } else {
        Some(category.as_str())
    };
    let (products, next_after_id) = list_products(&pool, after_id, 25, cat_opt)
        .await
        .map_err(map_error)?;

    Ok(inertia::render(
        "Products/Index",
        props! {
            products => products,
            nextAfterId => next_after_id,
            afterId => after_id,
            category => category,
            categories => PRODUCT_CATEGORIES,
        },
    ))
}

pub async fn create() -> Page {
    inertia::render(
        "Products/Create",
        props! {
            categories => PRODUCT_CATEGORIES,
        },
    )
}

pub async fn store(
    pool: Inject<MssqlPool>,
    Valid(form): Valid<StoreProduct>,
) -> laravel::Result<Redirect> {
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
    .map_err(map_error)?;

    inertia::flash("toast", "Product created.")?;
    Ok(Redirect::to(format!("/products/{}", product.id)))
}

pub async fn show(
    pool: Inject<MssqlPool>,
    Params(raw_id): Params<String>,
) -> laravel::Result<Page> {
    let id = parse_id(&raw_id)?;
    let product = find_product(&pool, id).await.map_err(map_error)?;

    Ok(inertia::render(
        "Products/Show",
        props! {
            product => product,
        },
    ))
}

pub async fn edit(
    pool: Inject<MssqlPool>,
    Params(raw_id): Params<String>,
) -> laravel::Result<Page> {
    let id = parse_id(&raw_id)?;
    let product = find_product(&pool, id).await.map_err(map_error)?;

    Ok(inertia::render(
        "Products/Edit",
        props! {
            product => product,
            categories => PRODUCT_CATEGORIES,
        },
    ))
}

pub async fn update(
    pool: Inject<MssqlPool>,
    Params(raw_id): Params<String>,
    Valid(form): Valid<UpdateProduct>,
) -> laravel::Result<Redirect> {
    let id = parse_id(&raw_id)?;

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
    .map_err(map_error)?;

    inertia::flash("toast", "Product updated.")?;
    Ok(Redirect::to(format!("/products/{}", product.id)))
}

pub async fn destroy(
    pool: Inject<MssqlPool>,
    Params(raw_id): Params<String>,
) -> laravel::Result<Redirect> {
    let id = parse_id(&raw_id)?;
    delete_product(&pool, id).await.map_err(map_error)?;

    inertia::flash("toast", "Product deleted.")?;
    Ok(Redirect::to("/products"))
}

fn parse_id(raw: &str) -> laravel::Result<i64> {
    match raw.parse::<i64>() {
        Ok(id) if id > 0 => Ok(id),
        _ => Err(laravel::abort_with(404, "Product not found.")),
    }
}

fn map_error(err: ProductError) -> laravel::Error {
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
