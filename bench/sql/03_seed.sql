SET NOCOUNT ON;
SET STATISTICS TIME ON;

SET IDENTITY_INSERT dbo.products ON;

INSERT INTO dbo.products WITH (TABLOCK) (id, sku, name, category, price, stock, created_at, updated_at)
SELECT s.value,
       CONCAT(N'SKU-', RIGHT(CONCAT(N'0000000', s.value), 7)),
       CONCAT(N'Product ', s.value),
       CHOOSE(s.value % 10 + 1, N'books', N'electronics', N'fashion', N'food', N'garden',
                                N'health', N'home', N'sports', N'toys', N'automotive'),
       CAST((s.value * 7919 % 100000) / 100.0 + 1 AS DECIMAL(12,2)),
       CAST(s.value * 31 % 1000 AS INT),
       DATEADD(SECOND, CAST(s.value AS INT), CAST('2025-01-01T00:00:00' AS DATETIME2(3))),
       DATEADD(SECOND, CAST(s.value AS INT), CAST('2025-01-01T00:00:00' AS DATETIME2(3)))
FROM GENERATE_SERIES(CAST(1 AS BIGINT), CAST(1000000 AS BIGINT)) AS s;

SET IDENTITY_INSERT dbo.products OFF;

DBCC CHECKIDENT ('dbo.products', RESEED, 1000000) WITH NO_INFOMSGS;

SET STATISTICS TIME OFF;
