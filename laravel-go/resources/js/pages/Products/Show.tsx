import { Head, Link, router, usePage } from '@inertiajs/react';
import type { Product } from '@/types/product';

interface Props {
    product: Product;
}

export default function Show({ product }: Props) {
    const page = usePage();
    const toast = page.flash?.toast;

    function handleDelete() {
        if (!window.confirm(`Delete ${product.sku} (${product.name})?`)) {
            return;
        }
        router.delete(`/products/${product.id}`);
    }

    return (
        <>
            <Head title={product.name} />
            <div className="min-h-screen bg-[#FDFDFC] px-6 py-10 text-[#1b1b18] dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
                <div className="mx-auto max-w-2xl space-y-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <Link
                                href="/products"
                                className="text-xs text-[#706f6c] hover:underline dark:text-[#A1A09A]"
                            >
                                ← Back to Products
                            </Link>
                            <h1 className="mt-1 text-2xl font-medium">{product.name}</h1>
                        </div>
                        <div className="flex items-center gap-2">
                            <Link
                                href={`/products/${product.id}/edit`}
                                className="rounded-sm border border-black bg-[#1b1b18] px-4 py-1.5 text-sm font-medium text-white hover:bg-black dark:border-[#eeeeec] dark:bg-[#eeeeec] dark:text-[#1C1C1A]"
                            >
                                Edit
                            </Link>
                            <button
                                type="button"
                                onClick={handleDelete}
                                className="rounded-sm border border-[#F53003] px-4 py-1.5 text-sm text-[#F53003] hover:bg-[#F53003] hover:text-white"
                            >
                                Delete
                            </button>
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

                    <dl className="divide-y divide-[#e3e3e0] rounded-lg border border-[#e3e3e0] bg-white dark:divide-[#3E3E3A] dark:border-[#3E3E3A] dark:bg-[#161615]">
                        <div className="grid grid-cols-3 px-5 py-3 text-sm">
                            <dt className="text-[#706f6c] dark:text-[#A1A09A]">ID</dt>
                            <dd className="col-span-2 font-mono">{product.id}</dd>
                        </div>
                        <div className="grid grid-cols-3 px-5 py-3 text-sm">
                            <dt className="text-[#706f6c] dark:text-[#A1A09A]">SKU</dt>
                            <dd className="col-span-2 font-mono">{product.sku}</dd>
                        </div>
                        <div className="grid grid-cols-3 px-5 py-3 text-sm">
                            <dt className="text-[#706f6c] dark:text-[#A1A09A]">Category</dt>
                            <dd className="col-span-2">{product.category}</dd>
                        </div>
                        <div className="grid grid-cols-3 px-5 py-3 text-sm">
                            <dt className="text-[#706f6c] dark:text-[#A1A09A]">Price</dt>
                            <dd className="col-span-2 font-mono">${product.price}</dd>
                        </div>
                        <div className="grid grid-cols-3 px-5 py-3 text-sm">
                            <dt className="text-[#706f6c] dark:text-[#A1A09A]">Stock</dt>
                            <dd className="col-span-2 font-mono">{product.stock}</dd>
                        </div>
                        <div className="grid grid-cols-3 px-5 py-3 text-sm">
                            <dt className="text-[#706f6c] dark:text-[#A1A09A]">Created</dt>
                            <dd className="col-span-2 font-mono text-xs">{product.created_at}</dd>
                        </div>
                        <div className="grid grid-cols-3 px-5 py-3 text-sm">
                            <dt className="text-[#706f6c] dark:text-[#A1A09A]">Updated</dt>
                            <dd className="col-span-2 font-mono text-xs">{product.updated_at}</dd>
                        </div>
                    </dl>
                </div>
            </div>
        </>
    );
}
