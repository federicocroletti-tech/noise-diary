import { TestBed } from '@angular/core/testing';
import { MapContext } from '../floor-map/map-context.service';
import { BuildingAccess, buildingCapabilities, NO_BUILDING_ACCESS } from './building.access';

describe('building.access', () => {
  it('gives the diary owner full access and hides personal data in reserved mode', () => {
    expect(buildingCapabilities('open', 'owner', false)).toEqual({
      open: true,
      view3d: true,
      personalData: true,
      diaryLinks: true,
      edit: true,
    });
    expect(buildingCapabilities('open', 'owner', true)).toEqual({
      open: true,
      view3d: true,
      personalData: false,
      diaryLinks: false,
      edit: false,
    });
  });

  it('denies everything to viewers and to closed or loading sessions', () => {
    expect(buildingCapabilities('open', 'viewer', false)).toEqual(NO_BUILDING_ACCESS);
    expect(buildingCapabilities('closed', 'owner', false)).toEqual(NO_BUILDING_ACCESS);
    expect(buildingCapabilities('loading', 'owner', false)).toEqual(NO_BUILDING_ACCESS);
  });

  it('leaves reserved mode when the diary closes', () => {
    const context = TestBed.inject(MapContext);
    const access = TestBed.inject(BuildingAccess);
    context.sessionState.set('open');
    access.privacyMode.set(true);
    TestBed.tick();
    expect(access.capabilities().personalData).toBe(false);

    context.sessionState.set('closed');
    TestBed.tick();

    expect(access.privacyMode()).toBe(false);
    expect(access.capabilities().open).toBe(false);
  });
});
