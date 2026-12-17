import { Link, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';
import type { Product } from '@/types/product';

interface Props {
    action: string;
    method: 'post' | 'patch';
    categories: string[];
    submitLabel: string;
    cancelHref: string;
    product?: Product;
}

export default function ProductForm({ action, method, categories, submitLabel, cancelHref, product }: Props) {
    const { data, setData, post, patch, processing, errors } = useForm({
        sku: product?.sku ?? '',
        name: product?.name ?? '',
        category: product?.category ?? categories[0] ?? 'books',
        price: product?.price ?? '',
        stock: product?.stock ?? 0,
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (method === 'post') {
            post(action);
        } else {
            patch(action);
        }
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-5">
            <div>
                <label htmlFor="sku" className="block text-sm font-medium text-[#1b1b18] dark:text-[#EDEDEC]">
                    SKU
                </label>
                <input
                    id="sku"
                    type="text"
                    value={data.sku}
                    onChange={(e) => setData('sku', e.target.value.toUpperCase())}
                    placeholder="SKU-0000001"
                    className="mt-1.5 w-full rounded-sm border border-[#e3e3e0] bg-white px-3 py-2 text-sm text-[#1b1b18] focus:border-[#1b1b18] focus:outline-none dark:border-[#3E3E3A] dark:bg-[#161615] dark:text-[#EDEDEC]"
                />
                {errors.sku && <p className="mt-1 text-xs text-[#F53003]">{errors.sku}</p>}
            </div>

            <div>
                <label htmlFor="name" className="block text-sm font-medium text-[#1b1b18] dark:text-[#EDEDEC]">
                    Name
                </label>
                <input
                    id="name"
                    type="text"
                    value={data.name}
                    onChange={(e) => setData('name', e.target.value)}
                    placeholder="Product name"
                    className="mt-1.5 w-full rounded-sm border border-[#e3e3e0] bg-white px-3 py-2 text-sm text-[#1b1b18] focus:border-[#1b1b18] focus:outline-none dark:border-[#3E3E3A] dark:bg-[#161615] dark:text-[#EDEDEC]"
                />
                {errors.name && <p className="mt-1 text-xs text-[#F53003]">{errors.name}</p>}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                    <label htmlFor="category" className="block text-sm font-medium text-[#1b1b18] dark:text-[#EDEDEC]">
                        Category
                    </label>
                    <select
                        id="category"
                        value={data.category}
                        onChange={(e) => setData('category', e.target.value)}
                        className="mt-1.5 w-full rounded-sm border border-[#e3e3e0] bg-white px-3 py-2 text-sm text-[#1b1b18] focus:border-[#1b1b18] focus:outline-none dark:border-[#3E3E3A] dark:bg-[#161615] dark:text-[#EDEDEC]"
                    >
                        {categories.map((cat) => (
                            <option key={cat} value={cat}>
                                {cat}
                            </option>
                        ))}
                    </select>
                    {errors.category && <p className="mt-1 text-xs text-[#F53003]">{errors.category}</p>}
                </div>

                <div>
                    <label htmlFor="price" className="block text-sm font-medium text-[#1b1b18] dark:text-[#EDEDEC]">
                        Price
                    </label>
                    <input
                        id="price"
                        type="text"
                        value={data.price}
                        onChange={(e) => setData('price', e.target.value)}
                        placeholder="99.90"
                        className="mt-1.5 w-full rounded-sm border border-[#e3e3e0] bg-white px-3 py-2 text-sm text-[#1b1b18] focus:border-[#1b1b18] focus:outline-none dark:border-[#3E3E3A] dark:bg-[#161615] dark:text-[#EDEDEC]"
                    />
                    {errors.price && <p className="mt-1 text-xs text-[#F53003]">{errors.price}</p>}
                </div>

                <div>
                    <label htmlFor="stock" className="block text-sm font-medium text-[#1b1b18] dark:text-[#EDEDEC]">
                        Stock
                    </label>
                    <input
                        id="stock"
                        type="number"
                        min={0}
                        max={1000000}
                        value={data.stock}
                        onChange={(e) => setData('stock', Number(e.target.value))}
                        className="mt-1.5 w-full rounded-sm border border-[#e3e3e0] bg-white px-3 py-2 text-sm text-[#1b1b18] focus:border-[#1b1b18] focus:outline-none dark:border-[#3E3E3A] dark:bg-[#161615] dark:text-[#EDEDEC]"
                    />
                    {errors.stock && <p className="mt-1 text-xs text-[#F53003]">{errors.stock}</p>}
                </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
                <button
                    type="submit"
                    disabled={processing}
                    className="rounded-sm border border-black bg-[#1b1b18] px-5 py-2 text-sm font-medium text-white hover:bg-black disabled:opacity-50 dark:border-[#eeeeec] dark:bg-[#eeeeec] dark:text-[#1C1C1A] dark:hover:bg-white"
                >
                    {processing ? 'Saving...' : submitLabel}
                </button>
                <Link
                    href={cancelHref}
                    className="rounded-sm border border-[#e3e3e0] px-4 py-2 text-sm text-[#706f6c] hover:text-[#1b1b18] dark:border-[#3E3E3A] dark:text-[#A1A09A] dark:hover:text-[#EDEDEC]"
                >
                    Cancel
                </Link>
            </div>
        </form>
    );
}
