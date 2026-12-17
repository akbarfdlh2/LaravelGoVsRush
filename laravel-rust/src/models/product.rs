use rust_decimal::Decimal;
use serde::Serialize;
use tiberius::{Row, error::Error as TiberiusError};
use time::PrimitiveDateTime;

use crate::services::MssqlPool;

pub const PRODUCT_CATEGORIES: [&str; 10] = [
    "books",
    "electronics",
    "fashion",
    "food",
    "garden",
    "health",
    "home",
    "sports",
    "toys",
    "automotive",
];

#[derive(Debug, Clone, Serialize)]
pub struct Product {
    pub id: i64,
    pub sku: String,
    pub name: String,
    pub category: String,
    pub price: String,
    pub stock: i32,
    pub created_at: String,
    pub updated_at: String,
}

pub struct ProductCreate<'a> {
    pub sku: &'a str,
    pub name: &'a str,
    pub category: &'a str,
    pub price: &'a str,
    pub stock: i32,
}

pub struct ProductPatch<'a> {
    pub sku: Option<&'a str>,
    pub name: Option<&'a str>,
    pub category: Option<&'a str>,
    pub price: Option<&'a str>,
    pub stock: Option<i32>,
}

pub enum ProductError {
    NotFound,
    DuplicateSku,
    Db(String),
}

const SQL_GET_PRODUCT: &str = "SELECT id, sku, name, category, price, stock, created_at, updated_at FROM dbo.products WHERE id = @p1";
const SQL_LIST_PRODUCTS: &str = "SELECT TOP (@p1) id, sku, name, category, price, stock, created_at, updated_at FROM dbo.products WHERE id > @p2 ORDER BY id";
const SQL_LIST_PRODUCTS_BY_CATEGORY: &str = "SELECT TOP (@p1) id, sku, name, category, price, stock, created_at, updated_at FROM dbo.products WHERE category = @p2 AND id > @p3 ORDER BY id";
const SQL_CREATE_PRODUCT: &str = "INSERT INTO dbo.products (sku, name, category, price, stock, created_at, updated_at) OUTPUT INSERTED.id, INSERTED.sku, INSERTED.name, INSERTED.category, INSERTED.price, INSERTED.stock, INSERTED.created_at, INSERTED.updated_at VALUES (@p1, @p2, @p3, @p4, @p5, SYSUTCDATETIME(), SYSUTCDATETIME())";
const SQL_UPDATE_PRODUCT: &str = "UPDATE dbo.products SET sku = COALESCE(@p1, sku), name = COALESCE(@p2, name), category = COALESCE(@p3, category), price = COALESCE(@p4, price), stock = COALESCE(@p5, stock), updated_at = SYSUTCDATETIME() OUTPUT INSERTED.id, INSERTED.sku, INSERTED.name, INSERTED.category, INSERTED.price, INSERTED.stock, INSERTED.created_at, INSERTED.updated_at WHERE id = @p6";
const SQL_DELETE_PRODUCT: &str = "DELETE FROM dbo.products WHERE id = @p1";

pub fn is_valid_category(category: &str) -> bool {
    PRODUCT_CATEGORIES.contains(&category)
}

fn row_to_product(row: &Row) -> Result<Product, ProductError> {
    let id: i64 = row
        .try_get(0)
        .map_err(|e| ProductError::Db(e.to_string()))?
        .ok_or_else(|| ProductError::Db("missing id".to_owned()))?;
    let sku: &str = row
        .try_get(1)
        .map_err(|e| ProductError::Db(e.to_string()))?
        .ok_or_else(|| ProductError::Db("missing sku".to_owned()))?;
    let name: &str = row
        .try_get(2)
        .map_err(|e| ProductError::Db(e.to_string()))?
        .ok_or_else(|| ProductError::Db("missing name".to_owned()))?;
    let category: &str = row
        .try_get(3)
        .map_err(|e| ProductError::Db(e.to_string()))?
        .ok_or_else(|| ProductError::Db("missing category".to_owned()))?;
    let mut price: Decimal = row
        .try_get(4)
        .map_err(|e| ProductError::Db(e.to_string()))?
        .ok_or_else(|| ProductError::Db("missing price".to_owned()))?;
    price.rescale(2);
    let stock: i32 = row
        .try_get(5)
        .map_err(|e| ProductError::Db(e.to_string()))?
        .ok_or_else(|| ProductError::Db("missing stock".to_owned()))?;
    let created_at: PrimitiveDateTime = row
        .try_get(6)
        .map_err(|e| ProductError::Db(e.to_string()))?
        .ok_or_else(|| ProductError::Db("missing created_at".to_owned()))?;
    let updated_at: PrimitiveDateTime = row
        .try_get(7)
        .map_err(|e| ProductError::Db(e.to_string()))?
        .ok_or_else(|| ProductError::Db("missing updated_at".to_owned()))?;

    Ok(Product {
        id,
        sku: sku.to_owned(),
        name: name.to_owned(),
        category: category.to_owned(),
        price: price.to_string(),
        stock,
        created_at: format_iso_utc(created_at),
        updated_at: format_iso_utc(updated_at),
    })
}

fn format_iso_utc(dt: PrimitiveDateTime) -> String {
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.{:03}Z",
        dt.year(),
        u8::from(dt.month()),
        dt.day(),
        dt.hour(),
        dt.minute(),
        dt.second(),
        dt.millisecond()
    )
}

fn classify_tiberius_error(err: TiberiusError) -> (ProductError, bool) {
    if let Some(code) = err.code() {
        if code == 2627 || code == 2601 {
            return (ProductError::DuplicateSku, false);
        }
        return (ProductError::Db(err.to_string()), false);
    }
    (ProductError::Db(err.to_string()), true)
}

fn finish_query_err(conn: &mut crate::services::mssql::MssqlConn, err: TiberiusError) -> ProductError {
    let (mapped, broken) = classify_tiberius_error(err);
    if broken {
        conn.broken = true;
    }
    mapped
}

pub async fn find_product(pool: &MssqlPool, id: i64) -> Result<Product, ProductError> {
    let mut conn = pool.get().await.map_err(|e| ProductError::Db(e.to_string()))?;
    let res = match conn.client.query(SQL_GET_PRODUCT, &[&id]).await {
        Ok(stream) => stream.into_row().await,
        Err(e) => Err(e),
    };

    let row = res.map_err(|e| finish_query_err(&mut conn, e))?;
    match row {
        Some(row) => row_to_product(&row),
        None => Err(ProductError::NotFound),
    }
}

pub async fn list_products(
    pool: &MssqlPool,
    after_id: i64,
    limit: usize,
    category: Option<&str>,
) -> Result<(Vec<Product>, Option<i64>), ProductError> {
    let fetch_limit = (limit + 1) as i64;
    let mut conn = pool.get().await.map_err(|e| ProductError::Db(e.to_string()))?;
    let res = match category {
        Some(cat) => match conn
            .client
            .query(SQL_LIST_PRODUCTS_BY_CATEGORY, &[&fetch_limit, &cat, &after_id])
            .await
        {
            Ok(stream) => stream.into_first_result().await,
            Err(e) => Err(e),
        },
        None => match conn
            .client
            .query(SQL_LIST_PRODUCTS, &[&fetch_limit, &after_id])
            .await
        {
            Ok(stream) => stream.into_first_result().await,
            Err(e) => Err(e),
        },
    };

    let rows = res.map_err(|e| finish_query_err(&mut conn, e))?;
    let mut items = Vec::with_capacity(limit);
    let mut next_after_id = None;
    for row in &rows {
        let product = row_to_product(row)?;
        if items.len() == limit {
            next_after_id = items.last().map(|p: &Product| p.id);
            break;
        }
        items.push(product);
    }

    Ok((items, next_after_id))
}

pub async fn create_product(pool: &MssqlPool, input: ProductCreate<'_>) -> Result<Product, ProductError> {
    let mut conn = pool.get().await.map_err(|e| ProductError::Db(e.to_string()))?;
    let res = match conn
        .client
        .query(
            SQL_CREATE_PRODUCT,
            &[&input.sku, &input.name, &input.category, &input.price, &input.stock],
        )
        .await
    {
        Ok(stream) => stream.into_row().await,
        Err(e) => Err(e),
    };

    let row = res.map_err(|e| finish_query_err(&mut conn, e))?;
    match row {
        Some(row) => row_to_product(&row),
        None => Err(ProductError::Db("insert returned no row".to_owned())),
    }
}

pub async fn update_product(
    pool: &MssqlPool,
    id: i64,
    patch: ProductPatch<'_>,
) -> Result<Product, ProductError> {
    let mut conn = pool.get().await.map_err(|e| ProductError::Db(e.to_string()))?;
    let res = match conn
        .client
        .query(
            SQL_UPDATE_PRODUCT,
            &[
                &patch.sku,
                &patch.name,
                &patch.category,
                &patch.price,
                &patch.stock,
                &id,
            ],
        )
        .await
    {
        Ok(stream) => stream.into_row().await,
        Err(e) => Err(e),
    };

    let row = res.map_err(|e| finish_query_err(&mut conn, e))?;
    match row {
        Some(row) => row_to_product(&row),
        None => Err(ProductError::NotFound),
    }
}

pub async fn delete_product(pool: &MssqlPool, id: i64) -> Result<(), ProductError> {
    let mut conn = pool.get().await.map_err(|e| ProductError::Db(e.to_string()))?;
    let res = conn
        .client
        .execute(SQL_DELETE_PRODUCT, &[&id])
        .await
        .map_err(|e| finish_query_err(&mut conn, e))?;

    if res.total() == 0 {
        return Err(ProductError::NotFound);
    }

    Ok(())
}
