package feature_test

import (
	"fmt"
	"testing"

	"app/tests"
)

func TestProductsCRUDAndValidation(t *testing.T) {
	client := tests.New(t)

	client.GetJSON("/api/products/1").
		AssertOK().
		AssertJSONPath("data.id", 1).
		AssertJSONPath("data.sku", "SKU-0000001")

	client.GetJSON("/api/products/0").
		AssertNotFound().
		AssertExactJSON(map[string]any{"message": "Product not found."})

	client.GetJSON("/api/products/abc").
		AssertNotFound().
		AssertExactJSON(map[string]any{"message": "Product not found."})

	client.GetJSON("/api/products?limit=5&after_id=0&category=books").
		AssertOK().
		AssertJSONCount("data", 5).
		AssertJSONPath("data.0.category", "books").
		AssertJSONPath("next_after_id", 50)

	client.GetJSON("/api/products?after_id=999990&limit=20").
		AssertOK().
		AssertJSONCount("data", 10).
		AssertJSONPath("next_after_id", nil)

	client.GetJSON("/api/products?limit=51&after_id=-1&category=invalid").
		AssertUnprocessable().
		AssertInvalid("limit", "after_id", "category")

	var createdID int64
	client.PostJSON("/api/products", map[string]any{
		"sku":      "TEST-GO-001",
		"name":     "Test Go Product",
		"category": "books",
		"price":    "100",
		"stock":    0,
	}).
		AssertCreated().
		AssertJSONPath("data.sku", "TEST-GO-001").
		AssertJSONPath("data.price", "100.00").
		AssertJSONPath("data.stock", 0).
		AssertJSONPathWhere("data.id", func(v int64) bool {
			createdID = v
			return v > 0
		})

	t.Cleanup(func() {
		if createdID > 0 {
			client.Delete(fmt.Sprintf("/api/products/%d", createdID))
		}
	})

	client.PostJSON("/api/products", map[string]any{
		"sku":      "TEST-GO-001",
		"name":     "Dup",
		"category": "books",
		"price":    "10.00",
		"stock":    1,
	}).
		AssertUnprocessable().
		AssertInvalid("sku")

	client.PostJSON("/api/products", map[string]any{
		"sku":      "bad sku!",
		"name":     "",
		"category": "unknown",
		"price":    "-5.123",
		"stock":    -1,
	}).
		AssertUnprocessable().
		AssertInvalid("sku", "name", "category", "price", "stock")

	client.PatchJSON(fmt.Sprintf("/api/products/%d", createdID), map[string]any{
		"price": "42.5",
		"stock": 12,
	}).
		AssertOK().
		AssertJSONPath("data.sku", "TEST-GO-001").
		AssertJSONPath("data.price", "42.50").
		AssertJSONPath("data.stock", 12)

	client.PatchJSON(fmt.Sprintf("/api/products/%d", createdID), map[string]any{}).
		AssertUnprocessable().
		AssertInvalid("body")

	client.PatchJSON(fmt.Sprintf("/api/products/%d", createdID), map[string]any{
		"sku": "SKU-0000001",
	}).
		AssertUnprocessable().
		AssertInvalid("sku")

	client.Delete(fmt.Sprintf("/api/products/%d", createdID)).
		AssertNoContent()
	createdID = 0

	client.GetJSON("/api/products/99999999").AssertNotFound()
	client.Delete("/api/products/99999999").AssertNotFound()
}
