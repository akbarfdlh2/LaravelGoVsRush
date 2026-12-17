package services

import (
	"context"
	"database/sql"

	laravel "go.laravel.com"
	"go.laravel.com/config"
)

type Services struct {
	MSSQL *sql.DB
}

func New(env *config.Env, app *laravel.App) Services {
	poolMax := env.Int("MSSQL_POOL_MAX", 20)
	if poolMax < 1 {
		poolMax = 1
	}

	var mssql *sql.DB
	if dsn := env.String("MSSQL_URL"); dsn != "" {
		mssql = openMSSQL(dsn, poolMax, env.String("APP_ENV") != "testing")
	}

	return Services{
		MSSQL: mssql,
	}
}

func From(ctx context.Context) *Services {
	return laravel.ServicesOf[*Services](ctx)
}
