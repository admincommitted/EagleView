import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Tags } from 'lucide-react-native';
import { CategoryForm } from '@/components/categories/CategoryForm';
import { EmptyPage } from '@/components/common/EmptyPage';
import { useHelpdeskStore } from '@/store/helpdeskStore';

/** A new category, or with ?id= the one to edit. */
export default function CategoryFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // kept as it was when the page opened, so that a removal does not pull it away while the page closes
  const [category] = useState(() =>
    useHelpdeskStore.getState().me?.categories.find((entry) => String(entry.id) === id),
  );

  if (id && !category) return <EmptyPage title="Category" icon={Tags} text="This category was not found." showBack />;
  return <CategoryForm category={category} />;
}
