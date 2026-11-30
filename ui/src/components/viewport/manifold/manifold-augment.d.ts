/**
 * Type declarations and augmentations for manifold-3d (v2.5.1).
 *
 * Augments manifold-3d to expose status inspection methods and Emscripten status enums.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import 'manifold-3d';
import 'manifold-3d/manifold-encapsulated-types';

declare module 'manifold-3d/manifold-encapsulated-types' {
  export interface QualityStatus {
    value: number;
    name?: string;
    toString(): string;
  }

  export interface Manifold {
    status(): QualityStatus;
  }
}

declare module 'manifold-3d' {
  export interface QualityStatus {
    value: number;
    name?: string;
    toString(): string;
  }

  export interface ManifoldStatusEnum {
    NoError: QualityStatus;
    NonFiniteVertex: QualityStatus;
    NotManifold: QualityStatus;
    VertexOutOfBounds: QualityStatus;
    PropertiesWrongLength: QualityStatus;
    MissingPositionProperties: QualityStatus;
    MergeVectorsDifferentLengths: QualityStatus;
    MergeIndexOutOfBounds: QualityStatus;
    TransformWrongLength: QualityStatus;
    RunIndexWrongLength: QualityStatus;
    FaceIDWrongLength: QualityStatus;
    InvalidConstruction: QualityStatus;
    values: Record<number, QualityStatus>;
  }

  export interface ManifoldToplevel {
    status?: ManifoldStatusEnum;
  }
}

declare module 'manifold-3d/manifold.wasm?url' {
  const wasmUrl: string;
  export default wasmUrl;
}
