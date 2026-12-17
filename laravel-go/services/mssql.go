package services

import (
	"context"
	"database/sql"
	"sync"
	"time"

	_ "github.com/microsoft/go-mssqldb"
)

func openMSSQL(dsn string, poolMax int, prewarm bool) *sql.DB {
	db, err := sql.Open("sqlserver", dsn)
	if err != nil {
		return nil
	}

	db.SetMaxOpenConns(poolMax)
	db.SetMaxIdleConns(poolMax)
	db.SetConnMaxLifetime(0)
	db.SetConnMaxIdleTime(0)

	if prewarm {
		prewarmMSSQL(db, poolMax)
	}

	return db
}

func prewarmMSSQL(db *sql.DB, count int) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := db.PingContext(ctx); err != nil {
		return
	}

	conns := make([]*sql.Conn, 0, count)
	var mu sync.Mutex
	var wg sync.WaitGroup

	for range count {
		wg.Add(1)
		go func() {
			defer wg.Done()
			conn, err := db.Conn(ctx)
			if err != nil {
				return
			}
			mu.Lock()
			conns = append(conns, conn)
			mu.Unlock()
		}()
	}

	wg.Wait()
	for _, conn := range conns {
		_ = conn.Close()
	}
}
