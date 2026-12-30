/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as claims from "../claims.js";
import type * as constants from "../constants.js";
import type * as directory from "../directory.js";
import type * as lib_directory from "../lib/directory.js";
import type * as lib_guardedWrite from "../lib/guardedWrite.js";
import type * as quotes from "../quotes.js";
import type * as sheetsGateway from "../sheetsGateway.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  claims: typeof claims;
  constants: typeof constants;
  directory: typeof directory;
  "lib/directory": typeof lib_directory;
  "lib/guardedWrite": typeof lib_guardedWrite;
  quotes: typeof quotes;
  sheetsGateway: typeof sheetsGateway;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
