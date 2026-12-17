import { Emitter } from "../core/events";
import type { TextModel } from "./textModel";
import type { IMarker, IMarkerData } from "./types";

export class MarkerService {
  private readonly markerEmitter = new Emitter<ReadonlyArray<IMarker>>();
  onDidChangeMarkers = this.markerEmitter.event;

  setModelMarkers(model: TextModel, owner: string, data: IMarkerData[]): void {
    model.setMarkers(owner, data);
    this.markerEmitter.fire(this.getModelMarkers({ resource: model.uri }));
  }

  getModelMarkers(
    filter: { resource?: unknown; owner?: string; severity?: number } = {},
  ): IMarker[] {
    const result: IMarker[] = [];
    for (const model of models) {
      if (filter.resource && String(filter.resource) !== String(model.uri)) {
        continue;
      }
      for (const [owner, list] of getMarkersFor(model)) {
        if (filter.owner && filter.owner !== owner) {
          continue;
        }
        for (const marker of list) {
          if (filter.severity !== undefined && marker.severity !== filter.severity) {
            continue;
          }
          result.push({ ...marker, resource: model.uri, owner });
        }
      }
    }
    return result;
  }

  removeMarkers(model: TextModel, owner: string): void {
    model.removeMarkers(owner);
    this.markerEmitter.fire(this.getModelMarkers({ resource: model.uri }));
  }
}

const models = new Set<TextModel>();

export function trackModelForMarkers(model: TextModel): void {
  models.add(model);
}

export function untrackModelForMarkers(model: TextModel): void {
  models.delete(model);
}

function getMarkersFor(model: TextModel): Array<[string, IMarkerData[]]> {
  // TextModel exposes markers by owner through its public API.
  const result: Array<[string, IMarkerData[]]> = [];
  const anyModel = model as unknown as { markers?: Map<string, IMarkerData[]> };
  if (anyModel.markers) {
    for (const [owner, list] of anyModel.markers) {
      result.push([owner, list]);
    }
    return result;
  }
  return result;
}
