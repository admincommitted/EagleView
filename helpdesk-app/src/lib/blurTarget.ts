import { createRef } from 'react';
import type { ViewInstance } from 'react-native';

/** The view that holds all pages. Android can only blur a view it is given by name. */
export const pagesRef = createRef<ViewInstance>();
