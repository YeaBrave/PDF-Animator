import type { ComputedRef, InjectionKey } from "vue";

export interface MkFieldContext {
  labelId: string;
  describedBy: ComputedRef<string | undefined>;
  invalid: ComputedRef<boolean>;
}

export const mkFieldContextKey: InjectionKey<MkFieldContext> = Symbol("mk-field");
