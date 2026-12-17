SET NOCOUNT ON;

DROP TABLE IF EXISTS dbo.products;

CREATE TABLE dbo.products (
    id          BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT pk_products PRIMARY KEY CLUSTERED,
    sku         NVARCHAR(32)   NOT NULL,
    name        NVARCHAR(120)  NOT NULL,
    category    NVARCHAR(32)   NOT NULL,
    price       DECIMAL(12,2)  NOT NULL,
    stock       INT            NOT NULL,
    created_at  DATETIME2(3)   NOT NULL,
    updated_at  DATETIME2(3)   NOT NULL
);

CREATE UNIQUE INDEX ux_products_sku ON dbo.products (sku);
CREATE INDEX ix_products_category_id ON dbo.products (category, id);
