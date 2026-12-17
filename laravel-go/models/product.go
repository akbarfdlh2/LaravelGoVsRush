package models

import (
	"context"
	"database/sql"
	"errors"
	"time"

	mssql "github.com/microsoft/go-mssqldb"
)

const timeFormatISO = "2006-01-02T15:04:05.000Z"

var ErrProductNotFound = errors.New("product not found")
var ErrDuplicateSKU = errors.New("duplicate sku")

var ProductCategories = []string{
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
}

type Product struct {
	ID        int64  `json:"id"`
	SKU       string `json:"sku"`
	Name      string `json:"name"`
	Category  string `json:"category"`
	Price     string `json:"price"`
	Stock     int    `json:"stock"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
}

type ProductCreate struct {
	SKU      string
	Name     string
	Category string
	Price    string
	Stock    int
}

type ProductPatch struct {
	SKU      sql.NullString
	Name     sql.NullString
	Category sql.NullString
	Price    sql.NullString
	Stock    sql.NullInt32
}

const (
	sqlGetProduct = `SELECT id, sku, name, category, price, stock, created_at, updated_at FROM dbo.products WHERE id = @p1`

	sqlListProducts = `SELECT TOP (@p1) id, sku, name, category, price, stock, created_at, updated_at FROM dbo.products WHERE id > @p2 ORDER BY id`

	sqlListProductsByCategory = `SELECT TOP (@p1) id, sku, name, category, price, stock, created_at, updated_at FROM dbo.products WHERE category = @p2 AND id > @p3 ORDER BY id`

	sqlCreateProduct = `INSERT INTO dbo.products (sku, name, category, price, stock, created_at, updated_at) OUTPUT INSERTED.id, INSERTED.sku, INSERTED.name, INSERTED.category, INSERTED.price, INSERTED.stock, INSERTED.created_at, INSERTED.updated_at VALUES (@p1, @p2, @p3, @p4, @p5, SYSUTCDATETIME(), SYSUTCDATETIME())`

	sqlUpdateProduct = `UPDATE dbo.products SET sku = COALESCE(@p1, sku), name = COALESCE(@p2, name), category = COALESCE(@p3, category), price = COALESCE(@p4, price), stock = COALESCE(@p5, stock), updated_at = SYSUTCDATETIME() OUTPUT INSERTED.id, INSERTED.sku, INSERTED.name, INSERTED.category, INSERTED.price, INSERTED.stock, INSERTED.created_at, INSERTED.updated_at WHERE id = @p6`

	sqlDeleteProduct = `DELETE FROM dbo.products WHERE id = @p1`
)

func IsValidCategory(category string) bool {
	for _, c := range ProductCategories {
		if c == category {
			return true
		}
	}
	return false
}

func scanProduct(scanner interface{ Scan(...any) error }) (Product, error) {
	var p Product
	var createdAt, updatedAt time.Time
	if err := scanner.Scan(&p.ID, &p.SKU, &p.Name, &p.Category, &p.Price, &p.Stock, &createdAt, &updatedAt); err != nil {
		return Product{}, err
	}
	p.CreatedAt = createdAt.UTC().Format(timeFormatISO)
	p.UpdatedAt = updatedAt.UTC().Format(timeFormatISO)
	return p, nil
}

func mapMSSQLError(err error) error {
	var sqlErr mssql.Error
	if errors.As(err, &sqlErr) {
		num := sqlErr.SQLErrorNumber()
		if num == 2627 || num == 2601 {
			return ErrDuplicateSKU
		}
	}
	return err
}

func FindProduct(ctx context.Context, db *sql.DB, id int64) (Product, error) {
	p, err := scanProduct(db.QueryRowContext(ctx, sqlGetProduct, id))
	if errors.Is(err, sql.ErrNoRows) {
		return Product{}, ErrProductNotFound
	}
	return p, err
}

func ListProducts(ctx context.Context, db *sql.DB, afterID int64, limit int, category string) ([]Product, *int64, error) {
	fetchLimit := int64(limit + 1)
	var rows *sql.Rows
	var err error
	if category != "" {
		rows, err = db.QueryContext(ctx, sqlListProductsByCategory, fetchLimit, category, afterID)
	} else {
		rows, err = db.QueryContext(ctx, sqlListProducts, fetchLimit, afterID)
	}
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()

	items := make([]Product, 0, limit)
	var nextAfterID *int64
	for rows.Next() {
		p, err := scanProduct(rows)
		if err != nil {
			return nil, nil, err
		}
		if len(items) == limit {
			lastID := items[len(items)-1].ID
			nextAfterID = &lastID
			break
		}
		items = append(items, p)
	}
	if err := rows.Err(); err != nil {
		return nil, nil, err
	}
	return items, nextAfterID, nil
}

func CreateProduct(ctx context.Context, db *sql.DB, input ProductCreate) (Product, error) {
	p, err := scanProduct(db.QueryRowContext(
		ctx,
		sqlCreateProduct,
		input.SKU,
		input.Name,
		input.Category,
		input.Price,
		input.Stock,
	))
	if err != nil {
		return Product{}, mapMSSQLError(err)
	}
	return p, nil
}

func UpdateProduct(ctx context.Context, db *sql.DB, id int64, patch ProductPatch) (Product, error) {
	p, err := scanProduct(db.QueryRowContext(
		ctx,
		sqlUpdateProduct,
		patch.SKU,
		patch.Name,
		patch.Category,
		patch.Price,
		patch.Stock,
		id,
	))
	if errors.Is(err, sql.ErrNoRows) {
		return Product{}, ErrProductNotFound
	}
	if err != nil {
		return Product{}, mapMSSQLError(err)
	}
	return p, nil
}

func DeleteProduct(ctx context.Context, db *sql.DB, id int64) error {
	res, err := db.ExecContext(ctx, sqlDeleteProduct, id)
	if err != nil {
		return err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return ErrProductNotFound
	}
	return nil
}
