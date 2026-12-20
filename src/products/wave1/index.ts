import type { defineProduct } from '../define.js';
import { wholesale } from './wholesale.js';
import { returns } from './returns.js';
import { citation } from './citation.js';
import { reviews } from './reviews.js';
import { kyb } from './kyb.js';

export const wave1: ReturnType<typeof defineProduct>[] = [wholesale, returns, citation, reviews, kyb];
