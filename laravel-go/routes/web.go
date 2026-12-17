package routes

import (
	"net/http"

	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/products"
	"app/handlers/welcome"
)

func Web(route *routing.Router, cfg *config.Config) {
	route.Get("/", welcome.Show)

	route.Get("/products", products.Index)
	route.Get("/products/create", products.Create)
	route.Post("/products", products.Store)
	route.Get("/products/{id}", products.Show)
	route.Get("/products/{id}/edit", products.Edit)
	route.Patch("/products/{id}", products.Update)
	route.Delete("/products/{id}", products.Destroy)

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
