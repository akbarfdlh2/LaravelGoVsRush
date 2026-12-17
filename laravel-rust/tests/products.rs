use laravel::testing::prelude::*;

#[laravel::test]
async fn products_crud_and_validation_work(app: Application) {
    app.get("/api/products/1")
        .await
        .assert_ok()
        .assert_json(json!({ "data": { "id": 1, "sku": "SKU-0000001" } }));

    app.get("/api/products/0")
        .await
        .assert_not_found()
        .assert_exact_json(json!({ "message": "Product not found." }));

    app.get("/api/products/abc")
        .await
        .assert_not_found()
        .assert_exact_json(json!({ "message": "Product not found." }));

    let list_res = app
        .get("/api/products?limit=5&after_id=0&category=books")
        .await;
    list_res.assert_ok();
    let list_json: serde_json::Value = serde_json::from_slice(list_res.bytes()).unwrap();
    assert_eq!(list_json["data"].as_array().unwrap().len(), 5);
    assert_eq!(list_json["data"][0]["category"], "books");
    assert_eq!(list_json["next_after_id"], 50);

    let last_res = app.get("/api/products?after_id=999990&limit=20").await;
    last_res.assert_ok();
    let last_json: serde_json::Value = serde_json::from_slice(last_res.bytes()).unwrap();
    assert_eq!(last_json["data"].as_array().unwrap().len(), 10);
    assert!(last_json["next_after_id"].is_null());

    app.get("/api/products?limit=51&after_id=-1&category=invalid")
        .await
        .assert_unprocessable()
        .assert_invalid(&["limit", "after_id", "category"]);

    let create_res = app
        .post("/api/products")
        .json(json!({
            "sku": "TEST-RUST-001",
            "name": "Test Rust Product",
            "category": "books",
            "price": "100",
            "stock": 0
        }))
        .await;
    create_res.assert_created();
    let created: serde_json::Value = serde_json::from_slice(create_res.bytes()).unwrap();
    assert_eq!(created["data"]["sku"], "TEST-RUST-001");
    assert_eq!(created["data"]["price"], "100.00");
    assert_eq!(created["data"]["stock"], 0);
    let created_id = created["data"]["id"].as_i64().unwrap();

    app.post("/api/products")
        .json(json!({
            "sku": "TEST-RUST-001",
            "name": "Dup",
            "category": "books",
            "price": "10.00",
            "stock": 1
        }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["sku"]);

    app.post("/api/products")
        .json(json!({
            "sku": "bad sku!",
            "name": "",
            "category": "unknown",
            "price": "-5.123",
            "stock": -1
        }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["sku", "name", "category", "price", "stock"]);

    let patch_res = app
        .patch(format!("/api/products/{created_id}"))
        .json(json!({ "price": "42.5", "stock": 12 }))
        .await;
    patch_res.assert_ok();
    let patched: serde_json::Value = serde_json::from_slice(patch_res.bytes()).unwrap();
    assert_eq!(patched["data"]["sku"], "TEST-RUST-001");
    assert_eq!(patched["data"]["price"], "42.50");
    assert_eq!(patched["data"]["stock"], 12);

    app.patch(format!("/api/products/{created_id}"))
        .json(json!({}))
        .await
        .assert_unprocessable()
        .assert_invalid(&["body"]);

    app.patch(format!("/api/products/{created_id}"))
        .json(json!({ "sku": "SKU-0000001" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["sku"]);

    app.delete(format!("/api/products/{created_id}"))
        .await
        .assert_no_content();

    app.get("/api/products/99999999").await.assert_not_found();
    app.delete("/api/products/99999999").await.assert_not_found();
}
