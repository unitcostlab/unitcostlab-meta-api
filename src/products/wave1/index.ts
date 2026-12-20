import type { defineProduct } from '../define.js';
import { citation } from './citation.js';
import { kyb } from './kyb.js';

export const wave1: ReturnType<typeof defineProduct>[] = [citation, kyb];
