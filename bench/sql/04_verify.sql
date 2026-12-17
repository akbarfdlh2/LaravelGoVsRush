SET NOCOUNT ON;

DECLARE @go_count BIGINT = (SELECT COUNT_BIG(*) FROM bench_go.dbo.products);
DECLARE @rust_count BIGINT = (SELECT COUNT_BIG(*) FROM bench_rust.dbo.products);
DECLARE @go_checksum INT = (SELECT CHECKSUM_AGG(BINARY_CHECKSUM(*)) FROM bench_go.dbo.products);
DECLARE @rust_checksum INT = (SELECT CHECKSUM_AGG(BINARY_CHECKSUM(*)) FROM bench_rust.dbo.products);

SELECT 'bench_go' AS db, @go_count AS row_count, @go_checksum AS checksum_agg
UNION ALL
SELECT 'bench_rust', @rust_count, @rust_checksum;

IF @go_count <> 1000000 OR @rust_count <> 1000000
    THROW 50001, 'COUNT_BIG(*) is not 1000000 in both databases.', 1;

IF @go_checksum <> @rust_checksum
    THROW 50002, 'Checksums differ between bench_go and bench_rust.', 1;

SELECT 'OK' AS verify;
