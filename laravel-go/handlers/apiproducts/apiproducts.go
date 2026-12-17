package apiproducts

import (
	"database/sql"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
	"app/services"
)

type productResponse struct {
	Data models.Product `json:"data"`
}

type productListResponse struct {
	Data        []models.Product `json:"data"`
	NextAfterID *int64           `json:"next_after_id"`
}

type StoreProduct struct {
	SKU      string `json:"sku"`
	Name     string `json:"name"`
	Category string `json:"category"`
	Price    string `json:"price"`
	Stock    int    `json:"stock"`
}

func (f *StoreProduct) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.SKU, rule.Bail, rule.Required, rule.Max(32), rule.Regex(`^[A-Z0-9-]+$`)),
		rule.Field(&f.Name, rule.Bail, rule.Required, rule.Max(120)),
		rule.Field(&f.Category, rule.Bail, rule.Required, rule.In(models.ProductCategories...)),
		rule.Field(&f.Price, rule.Bail, rule.Required, rule.Regex(`^\d{1,10}(\.\d{1,2})?$`)),
		rule.Field(&f.Stock, rule.Bail, rule.Required, rule.Between(0, 1000000)),
	)
}

type UpdateProduct struct {
	SKU      validation.Sometimes[string] `json:"sku"`
	Name     validation.Sometimes[string] `json:"name"`
	Category validation.Sometimes[string] `json:"category"`
	Price    validation.Sometimes[string] `json:"price"`
	Stock    validation.Sometimes[int]    `json:"stock"`
}

func (f *UpdateProduct) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.SKU, rule.Bail, rule.Required, rule.Max(32), rule.Regex(`^[A-Z0-9-]+$`)),
		rule.Field(&f.Name, rule.Bail, rule.Required, rule.Max(120)),
		rule.Field(&f.Category, rule.Bail, rule.Required, rule.In(models.ProductCategories...)),
		rule.Field(&f.Price, rule.Bail, rule.Required, rule.Regex(`^\d{1,10}(\.\d{1,2})?$`)),
		rule.Field(&f.Stock, rule.Bail, rule.Required, rule.Between(0, 1000000)),
	)
}

func Index(r *web.Request) *web.Response {
	q := r.URL.Query()
	var invalid validation.Errors

	limit := 50
	if q.Has("limit") {
		rawLimit := strings.TrimSpace(q.Get("limit"))
		parsed, err := strconv.Atoi(rawLimit)
		if err != nil || parsed < 1 || parsed > 50 {
			invalid.Add("limit", "The limit field must be between 1 and 50.")
		} else {
			limit = parsed
		}
	}

	var afterID int64
	if q.Has("after_id") {
		rawAfter := strings.TrimSpace(q.Get("after_id"))
		parsed, err := strconv.ParseInt(rawAfter, 10, 64)
		if err != nil || parsed < 0 {
			invalid.Add("after_id", "The after_id field must be at least 0.")
		} else {
			afterID = parsed
		}
	}

	category := ""
	if q.Has("category") {
		rawCategory := strings.TrimSpace(q.Get("category"))
		if rawCategory != "" {
			if !models.IsValidCategory(rawCategory) {
				invalid.Add("category", "The selected category is invalid.")
			} else {
				category = rawCategory
			}
		}
	}

	if len(invalid) > 0 {
		return web.InvalidErrors(invalid)
	}

	db := services.From(r).MSSQL
	items, nextAfterID, err := models.ListProducts(r, db, afterID, limit, category)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(productListResponse{
		Data:        items,
		NextAfterID: nextAfterID,
	})
}

func Show(r *web.Request) *web.Response {
	id, ok := parseProductID(r)
	if !ok {
		return notFound()
	}

	db := services.From(r).MSSQL
	product, err := models.FindProduct(r, db, id)
	if errors.Is(err, models.ErrProductNotFound) {
		return notFound()
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(productResponse{Data: product})
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[StoreProduct]()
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

	return web.Created(productResponse{Data: product})
}

func Update(r *web.Request) *web.Response {
	id, ok := parseProductID(r)
	if !ok {
		return notFound()
	}

	form, err := r.Validate[UpdateProduct]()
	if err != nil {
		return web.Fail(err)
	}

	if !form.SKU.Present && !form.Name.Present && !form.Category.Present && !form.Price.Present && !form.Stock.Present {
		return web.Invalid("body", "At least one field must be provided.")
	}

	patch := models.ProductPatch{
		SKU:      sql.NullString{String: form.SKU.Value, Valid: form.SKU.Present},
		Name:     sql.NullString{String: form.Name.Value, Valid: form.Name.Present},
		Category: sql.NullString{String: form.Category.Value, Valid: form.Category.Present},
		Price:    sql.NullString{String: form.Price.Value, Valid: form.Price.Present},
		Stock:    sql.NullInt32{Int32: int32(form.Stock.Value), Valid: form.Stock.Present},
	}

	db := services.From(r).MSSQL
	product, err := models.UpdateProduct(r, db, id, patch)
	if errors.Is(err, models.ErrProductNotFound) {
		return notFound()
	}
	if errors.Is(err, models.ErrDuplicateSKU) {
		return web.Invalid("sku", "The sku has already been taken.")
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(productResponse{Data: product})
}

func Destroy(r *web.Request) *web.Response {
	id, ok := parseProductID(r)
	if !ok {
		return notFound()
	}

	db := services.From(r).MSSQL
	err := models.DeleteProduct(r, db, id)
	if errors.Is(err, models.ErrProductNotFound) {
		return notFound()
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}

func parseProductID(r *web.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		return 0, false
	}
	return id, true
}

func notFound() *web.Response {
	return web.Abortf(http.StatusNotFound, "Product not found.")
}
