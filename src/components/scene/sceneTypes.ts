import * as THREE from 'three';

export type GiftOpeningStage = 'idle' | 'walking' | 'picking' | 'opening' | 'revealed';

export interface GiftChoreographyState {
  stage: GiftOpeningStage;
  stageElapsed: number;
  selectedGiftId: string | null;
  treeFrozenRotationY: number;
  giftOriginWorld: THREE.Vector3;
  giftRestWorld: THREE.Vector3;
  giftHoldWorld: THREE.Vector3;
  giftCurrentWorld: THREE.Vector3;
  giftFacingRotY: number;
  snowmanStartWorld: THREE.Vector3;
  snowmanTargetWorld: THREE.Vector3;
  snowmanCurrentWorld: THREE.Vector3;
  snowmanCurrentRotY: number;
  idealCamPos: THREE.Vector3;
  idealCamTarget: THREE.Vector3;
  cameraAssistActive: boolean;
}

export function createInitialChoreographyState(): GiftChoreographyState {
  return {
    stage: 'idle',
    stageElapsed: 0,
    selectedGiftId: null,
    treeFrozenRotationY: 0,
    giftOriginWorld: new THREE.Vector3(),
    giftRestWorld: new THREE.Vector3(),
    giftHoldWorld: new THREE.Vector3(),
    giftCurrentWorld: new THREE.Vector3(),
    giftFacingRotY: -0.45,
    snowmanStartWorld: new THREE.Vector3(3.05, 0, 0.72),
    snowmanTargetWorld: new THREE.Vector3(3.05, 0, 0.72),
    snowmanCurrentWorld: new THREE.Vector3(3.05, 0, 0.72),
    snowmanCurrentRotY: -0.45,
    idealCamPos: new THREE.Vector3(0.85, 3.15, 10.6),
    idealCamTarget: new THREE.Vector3(0.85, 2.25, 0),
    cameraAssistActive: false,
  };
}
