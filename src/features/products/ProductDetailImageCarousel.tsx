import { useQuery } from '@tanstack/react-query'
import { ImageCarousel } from '@/components/media'
import { productBarcodeApi } from '@/services/api'
import { Skeleton } from '@/components/ui'

type ProductDetailImageCarouselProps = {
  productId: string
  /** Always render frame (placeholder when no images). */
  showEmpty?: boolean
}

export function ProductDetailImageCarousel({
  productId,
  showEmpty = true,
}: ProductDetailImageCarouselProps) {
  const images = useQuery({
    queryKey: ['products', productId, 'images'],
    queryFn: () => productBarcodeApi.images.list(productId),
  })

  if (images.isLoading) {
    return <Skeleton className="aspect-square w-full rounded-lg" />
  }

  const rows = (images.data ?? []).filter((img) => !!img.url)
  if (!rows.length && !showEmpty) return null

  return (
    <ImageCarousel
      size="hero"
      layout="gallery"
      autoPlay
      autoPlayInterval={4500}
      emptyLabel="No product image"
      images={rows.map((img) => ({
        id: img.id,
        url: img.url,
        alt: img.objectKey,
        primary: img.primary,
        mimeType: img.mimeType,
      }))}
    />
  )
}
