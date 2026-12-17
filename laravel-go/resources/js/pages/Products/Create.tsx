import { Head, Link } from '@inertiajs/react';
import ProductForm from '@/components/ProductForm';

interface Props {
    categories: string[];
}

export default function Create({ categories }: Props) {
    return (
        <>
            <Head title="New Product" />
            <div className="min-h-screen bg-[#FDFDFC] px-6 py-10 text-[#1b1b18] dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
                <div className="mx-auto max-w-2xl space-y-6">
                    <div>
                        <Link href="/products" className="text-xs text-[#706f6c] hover:underline dark:text-[#A1A09A]">
                            ← Back to Products
                        </Link>
                        <h1 className="mt-1 text-2xl font-medium">New Product</h1>
                    </div>

                    <div className="rounded-lg border border-[#e3e3e0] bg-white p-6 dark:border-[#3E3E3A] dark:bg-[#161615]">
                        <ProductForm
                            action="/products"
                            method="post"
                            categories={categories}
                            submitLabel="Create Product"
                            cancelHref="/products"
                        />
                    </div>
                </div>
            </div>
        </>
    );
}
