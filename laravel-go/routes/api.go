package routes

import (
	laravel "go.laravel.com"
	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/apiproducts"
)

func API(route *routing.Router, cfg *config.Config) {
	route.Get("/version", version)

	route.Get("/products", apiproducts.Index)
	route.Post("/products", apiproducts.Store)
	route.Get("/products/{id}", apiproducts.Show)
	route.Patch("/products/{id}", apiproducts.Update)
	route.Delete("/products/{id}", apiproducts.Destroy)
}

func version(*web.Request) *web.Response {
	return web.JSON(map[string]string{"laravel": laravel.Version})
}
