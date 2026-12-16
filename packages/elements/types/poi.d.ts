export declare const POI_DEFAULTS: {
    color: string;
    textColor: string;
    haloColor: string;
    font: string;
    labelKey: string;
    minZoom: number;
};
/**
 * @param {{
 *   id: string,
 *   src: string,
 *   labelKey?: string,
 *   idKey?: string,
 *   iconKey?: string,
 *   icons?: readonly { name: string, url: string }[],
 *   pinImage?: string,
 *   pinColorKey?: string,
 *   pinColors?: readonly { name: string, color: string }[],
 *   minZoom?: number,
 *   color?: string,
 *   textColor?: string,
 *   attribution?: string,
 * }} input
 * @returns {{ sourceId: string, hitId: string, pickedId: string | null,
 *   pinId: string | null, pinHitId: string | null, source: any, layers: any[] }}
 */
export declare function buildPoiSpec(input: {
    id: string;
    src: string;
    labelKey?: string;
    idKey?: string;
    iconKey?: string;
    icons?: readonly {
        name: string;
        url: string;
    }[];
    pinImage?: string;
    pinColorKey?: string;
    pinColors?: readonly {
        name: string;
        color: string;
    }[];
    minZoom?: number;
    color?: string;
    textColor?: string;
    attribution?: string;
}): {
    sourceId: string;
    hitId: string;
    pickedId: string | null;
    pinId: string | null;
    pinHitId: string | null;
    source: any;
    layers: any[];
};
