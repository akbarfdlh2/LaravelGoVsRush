import { Head, Link, router, usePage } from '@inertiajs/react';
import type { Product } from '@/types/product';

interface Props {
    products: Product[];
    nextAfterId: number | null;
    afterId: number;
    category: string;
    categories: string[];
}

export default function Index({ products, nextAfterId, afterId, category, categories }: Props) {
    const page = usePage();
    const toast = page.flash?.toast;

    function handleCategoryChange(nextCategory: string) {
        const params = nextCategory ? { category: nextCategory } : {};
        router.get('/products', params, { preserveScroll: true });
    }

    function handleDelete(product: Product) {
        if (!window.confirm(`Delete ${product.sku} (${product.name})?`)) {
            return;
        }
        router.delete(`/products/${product.id}`);
    }

    const nextHref =
        nextAfterId !== null
            ? category
                ? `/products?category=${encodeURIComponent(category)}&after_id=${nextAfterId}`
                : `/products?after_id=${nextAfterId}`
            : null;

    const resetHref = category ? `/products?category=${encodeURIComponent(category)}` : '/products';

    return (
        <>
            <Head title="Products" />
            <div className="min-h-screen bg-[#FDFDFC] px-6 py-10 text-[#1b1b18] dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
                <div className="mx-auto max-w-5xl space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <Link href="/" className="text-xs text-[#706f6c] hover:underline dark:text-[#A1A09A]">
                                ← Home
                            </Link>
                            <h1 className="mt-1 text-2xl font-medium">Products</h1>
                        </div>

                        <div className="flex items-center gap-3">
                            <select
                                aria-label="Filter category"
                                value={category}
                                onChange={(e) => handleCategoryChange(e.target.value)}
                                className="rounded-sm border border-[#e3e3e0] bg-white px-3 py-1.5 text-sm text-[#1b1b18] dark:border-[#3E3E3A] dark:bg-[#161615] dark:text-[#EDEDEC]"
                            >
                                <option value="">All categories</option>
                                {categories.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </select>

                            <Link
                                href="/products/create"
                                className="rounded-sm border border-black bg-[#1b1b18] px-4 py-1.5 text-sm font-medium text-white hover:bg-black dark:border-[#eeeeec] dark:bg-[#eeeeec] dark:text-[#1C1C1A]"
                            >
                                New Product
                            </Link>
                        </div>
                    </div>

                    {typeof toast === 'string' && (
                        <div
                            role="status"
                            className="rounded-sm border border-[#e3e3e0] bg-white px-4 py-2.5 text-sm text-[#1b1b18] dark:border-[#3E3E3A] dark:bg-[#161615] dark:text-[#EDEDEC]"
                        >
                            {toast}
                        </div>
                    )}

                    <div className="overflow-x-auto rounded-lg border border-[#e3e3e0] bg-white dark:border-[#3E3E3A] dark:bg-[#161615]">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b border-[#e3e3e0] text-xs uppercase text-[#706f6c] dark:border-[#3E3E3A] dark:text-[#A1A09A]">
                                <tr>
                                    <th className="px-4 py-3">ID</th>
                                    <th className="px-4 py-3">SKU</th>
                                    <th className="px-4 py-3">Name</th>
                                    <th className="px-4 py-3">Category</th>
                                    <th className="px-4 py-3 text-right">Price</th>
                                    <th className="px-4 py-3 text-right">Stock</th>
                                    <th className="px-4 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#e3e3e0] dark:divide-[#3E3E3A]">
                                {products.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-4 py-8 text-center text-[#706f6c] dark:text-[#A1A09A]"
                                        >
                                            No products found.
                                        </td>
                                    </tr>
                                ) : (
                                    products.map((product) => (
                                        <tr key={product.id} className="hover:bg-[#FDFDFC] dark:hover:bg-[#1c1c1a]">
                                            <td className="px-4 py-2.5 font-mono text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                                {product.id}
                                            </td>
                                            <td className="px-4 py-2.5 font-mono text-xs">{product.sku}</td>
                                            <td className="px-4 py-2.5 font-medium">
                                                <Link href={`/products/${product.id}`} className="hover:underline">
                                                    {product.name}
                                                </Link>
                                            </td>
                                            <td className="px-4 py-2.5">
                                                <span className="rounded-sm bg-[#f5f5f3] px-2 py-0.5 text-xs text-[#706f6c] dark:bg-[#242422] dark:text-[#A1A09A]">
                                                    {product.category}
                                                </span>
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono">${product.price}</td>
                                            <td className="px-4 py-2.5 text-right font-mono">{product.stock}</td>
                                            <td className="px-4 py-2.5 text-right">
                                                <div className="inline-flex items-center gap-3 text-xs">
                                                    <Link
                                                        href={`/products/${product.id}`}
                                                        className="text-[#706f6c] hover:text-[#1b1b18] hover:underline dark:text-[#A1A09A] dark:hover:text-[#EDEDEC]"
                                                    >
                                                        View
                                                    </Link>
                                                    <Link
                                                        href={`/products/${product.id}/edit`}
                                                        className="text-[#706f6c] hover:text-[#1b1b18] hover:underline dark:text-[#A1A09A] dark:hover:text-[#EDEDEC]"
                                                    >
                                                        Edit
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(product)}
                                                        className="text-[#F53003] hover:underline"
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex items-center justify-between text-sm">
                        <div className="text-[#706f6c] dark:text-[#A1A09A]">
                            Cursor: after_id={afterId}
                            {category ? ` · category=${category}` : ''}
                        </div>
                        <div className="flex items-center gap-3">
                            {afterId > 0 && (
                                <Link
                                    href={resetHref}
                                    className="rounded-sm border border-[#e3e3e0] px-3 py-1.5 text-xs hover:border-[#1b1b18] dark:border-[#3E3E3A] dark:hover:border-[#EDEDEC]"
                                >
                                    First Page
                                </Link>
                            )}
                            {nextHref && (
                                <Link
                                    href={nextHref}
                                    className="rounded-sm border border-black bg-[#1b1b18] px-4 py-1.5 text-xs font-medium text-white hover:bg-black dark:border-[#eeeeec] dark:bg-[#eeeeec] dark:text-[#1C1C1A]"
                                >
                                    Next →
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
