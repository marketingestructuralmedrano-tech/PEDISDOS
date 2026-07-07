/**
 * Dynamic high-quality food image mapping based on item names and categories.
 * Guarantees that even if a product has no image, a broken URL, or a placeholder,
 * it will render an elegant, representative food photo.
 */
export function getFoodFallbackImage(productName: string, categoryId?: string): string {
  const nameLower = productName.toLowerCase();
  
  if (nameLower.includes('hamburguesa') || nameLower.includes('burger')) {
    return 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80';
  }
  if (nameLower.includes('papa') || nameLower.includes('papas') || nameLower.includes('fries') || nameLower.includes('volcan')) {
    return 'https://images.unsplash.com/photo-1576107232684-1279f390859f?auto=format&fit=crop&w=800&q=80';
  }
  if (nameLower.includes('taco')) {
    return 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=800&q=80';
  }
  if (nameLower.includes('alita') || nameLower.includes('boneless') || nameLower.includes('wing') || nameLower.includes('chicken') || nameLower.includes('pollo') || nameLower.includes('ketira')) {
    return 'https://images.unsplash.com/photo-1608039829572-78524f79c4c7?auto=format&fit=crop&w=800&q=80';
  }
  if (nameLower.includes('crepa') || nameLower.includes('crepe') || nameLower.includes('pancake') || nameLower.includes('postre') || nameLower.includes('dulce') || nameLower.includes('helado')) {
    return 'https://images.unsplash.com/photo-1519676867240-f03562e64548?auto=format&fit=crop&w=800&q=80';
  }
  if (nameLower.includes('bebida') || nameLower.includes('frappe') || nameLower.includes('soda') || nameLower.includes('jugo') || nameLower.includes('refresco') || nameLower.includes('agua') || nameLower.includes('michelada')) {
    return 'https://images.unsplash.com/photo-1461023058943-070802877ba3?auto=format&fit=crop&w=800&q=80';
  }
  if (nameLower.includes('costilla') || nameLower.includes('ribs') || nameLower.includes('pork') || nameLower.includes('panceta') || nameLower.includes('porkbelly') || nameLower.includes('chicharron')) {
    return 'https://images.unsplash.com/photo-1544025162-8111f4a7a0eb?auto=format&fit=crop&w=800&q=80';
  }

  // fallback by categoryId
  if (categoryId) {
    const catLower = categoryId.toLowerCase();
    if (catLower.includes('hamburguesa')) {
      return 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80';
    }
    if (catLower.includes('papa')) {
      return 'https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?auto=format&fit=crop&w=800&q=80';
    }
    if (catLower.includes('taco')) {
      return 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=800&q=80';
    }
    if (catLower.includes('alita') || catLower.includes('wing') || catLower.includes('pollo')) {
      return 'https://images.unsplash.com/photo-1608039829572-78524f79c4c7?auto=format&fit=crop&w=800&q=80';
    }
    if (catLower.includes('postre') || catLower.includes('crepa') || catLower.includes('dulce')) {
      return 'https://images.unsplash.com/photo-1519676867240-f03562e64548?auto=format&fit=crop&w=800&q=80';
    }
    if (catLower.includes('bebida') || catLower.includes('frappe')) {
      return 'https://images.unsplash.com/photo-1461023058943-070802877ba3?auto=format&fit=crop&w=800&q=80';
    }
  }

  // General elegant fallback
  return 'https://images.unsplash.com/photo-1608039755401-74207cc5e282?auto=format&fit=crop&w=800&q=80';
}
