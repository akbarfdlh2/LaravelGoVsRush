SET NOCOUNT ON;

IF DB_ID(N'bench_go') IS NULL CREATE DATABASE bench_go;
IF DB_ID(N'bench_rust') IS NULL CREATE DATABASE bench_rust;
GO

ALTER DATABASE bench_go SET COMPATIBILITY_LEVEL = 160;
ALTER DATABASE bench_go SET RECOVERY SIMPLE;
ALTER DATABASE bench_rust SET COMPATIBILITY_LEVEL = 160;
ALTER DATABASE bench_rust SET RECOVERY SIMPLE;
GO

SELECT name, compatibility_level, recovery_model_desc
FROM sys.databases
WHERE name IN (N'bench_go', N'bench_rust');
