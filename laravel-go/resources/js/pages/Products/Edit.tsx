import { Head, Link } from '@inertiajs/react';
import ProductForm from '@/components/ProductForm';
import type { Product } from '@/types/product';

interface Props {
    product: Product;
    categories: string[];
}

export default function Edit({ product, categories }: Props) {
    return (
        <>
            <Head title={`Edit ${product.sku}`} />
            <div className="min-h-screen bg-[#FDFDFC] px-6 py-10 text-[#1b1b18] dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
                <div className="mx-auto max-w-2xl space-y-6">
                    <div>
                        <Link
                            href={`/products/${product.id}`}
                            className="text-xs text-[#706f6c] hover:underline dark:text-[#A1A09A]"
                        >
                            ← Back to Product
                        </Link>
                        <h1 className="mt-1 text-2xl font-medium">Edit {product.sku}</h1>
                    </div>

                    <div className="rounded-lg border border-[#e3e3e0] bg-white p-6 dark:border-[#3E3E3A] dark:bg-[#161615]">
                        <ProductForm
                            action={`/products/${product.id}`}
                            method="patch"
                            categories={categories}
                            submitLabel="Save Changes"
                            cancelHref={`/products/${product.id}`}
                            product={product}
                        />
                    </div>
                </div>
            </div>
        </>
    );
}
