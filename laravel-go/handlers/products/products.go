package products

import (
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/handlers/apiproducts"
	"app/models"
	"app/services"
)

func Index(r *web.Request) *web.Response {
	q := r.URL.Query()
	var afterID int64
	if rawAfter := strings.TrimSpace(q.Get("after_id")); rawAfter != "" {
		if parsed, err := strconv.ParseInt(rawAfter, 10, 64); err == nil && parsed >= 0 {
			afterID = parsed
		}
	}

	category := strings.TrimSpace(q.Get("category"))
	if !models.IsValidCategory(category) {
		category = ""
	}

	db := services.From(r).MSSQL
	items, nextAfterID, err := models.ListProducts(r, db, afterID, 25, category)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Products/Index", inertia.Props{
		"products":    items,
		"nextAfterId": nextAfterID,
		"afterId":     afterID,
		"category":    category,
		"categories":  models.ProductCategories,
	})
}

func Create(r *web.Request) *web.Response {
	return inertia.Render("Products/Create", inertia.Props{
		"categories": models.ProductCategories,
	})
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[apiproducts.StoreProduct]()
	if err != nil {
		return web.Fail(err)
	}

	db := services.From(r).MSSQL
	product, err := models.CreateProduct(r, db, models.ProductCreate{
		SKU:      form.SKU,
		Name:     form.Name,
		Category: form.Category,
		Price:    form.Price,
		Stock:    form.Stock,
	})
	if errors.Is(err, models.ErrDuplicateSKU) {
		return web.Invalid("sku", "The sku has already been taken.")
	}
	if err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", "Product created.")
	return web.Redirect(fmt.Sprintf("/products/%d", product.ID))
}

func Show(r *web.Request) *web.Response {
	id, ok := parseID(r)
	if !ok {
		return web.Abortf(http.StatusNotFound, "Product not found.")
	}

	db := services.From(r).MSSQL
	product, err := models.FindProduct(r, db, id)
	if errors.Is(err, models.ErrProductNotFound) {
		return web.Abortf(http.StatusNotFound, "Product not found.")
	}
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Products/Show", inertia.Props{
		"product": product,
	})
}

func Edit(r *web.Request) *web.Response {
	id, ok := parseID(r)
	if !ok {
		return web.Abortf(http.StatusNotFound, "Product not found.")
	}

	db := services.From(r).MSSQL
	product, err := models.FindProduct(r, db, id)
	if errors.Is(err, models.ErrProductNotFound) {
		return web.Abortf(http.StatusNotFound, "Product not found.")
	}
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Products/Edit", inertia.Props{
		"product":    product,
		"categories": models.ProductCategories,
	})
}

func Update(r *web.Request) *web.Response {
	id, ok := parseID(r)
	if !ok {
		return web.Abortf(http.StatusNotFound, "Product not found.")
	}

	form, err := r.Validate[apiproducts.UpdateProduct]()
	if err != nil {
		return web.Fail(err)
	}

	if !form.SKU.Present && !form.Name.Present && !form.Category.Present && !form.Price.Present && !form.Stock.Present {
		return web.Invalid("body", "At least one field must be provided.")
	}

	db := services.From(r).MSSQL
	product, err := models.UpdateProduct(r, db, id, models.ProductPatch{
		SKU:      sql.NullString{String: form.SKU.Value, Valid: form.SKU.Present},
		Name:     sql.NullString{String: form.Name.Value, Valid: form.Name.Present},
		Category: sql.NullString{String: form.Category.Value, Valid: form.Category.Present},
		Price:    sql.NullString{String: form.Price.Value, Valid: form.Price.Present},
		Stock:    sql.NullInt32{Int32: int32(form.Stock.Value), Valid: form.Stock.Present},
	})
	if errors.Is(err, models.ErrProductNotFound) {
		return web.Abortf(http.StatusNotFound, "Product not found.")
	}
	if errors.Is(err, models.ErrDuplicateSKU) {
		return web.Invalid("sku", "The sku has already been taken.")
	}
	if err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", "Product updated.")
	return web.Redirect(fmt.Sprintf("/products/%d", product.ID))
}

func Destroy(r *web.Request) *web.Response {
	id, ok := parseID(r)
	if !ok {
		return web.Abortf(http.StatusNotFound, "Product not found.")
	}

	db := services.From(r).MSSQL
	err := models.DeleteProduct(r, db, id)
	if errors.Is(err, models.ErrProductNotFound) {
		return web.Abortf(http.StatusNotFound, "Product not found.")
	}
	if err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", "Product deleted.")
	return web.Redirect("/products")
}

func parseID(r *web.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		return 0, false
	}
	return id, true
}
