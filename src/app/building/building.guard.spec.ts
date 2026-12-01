import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { MapContext } from '../floor-map/map-context.service';
import { buildingGuard } from './building.guard';

describe('buildingGuard', () => {
  async function check(): Promise<boolean | UrlTree> {
    const result = TestBed.runInInjectionContext(() =>
      buildingGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    ) as Observable<boolean | UrlTree>;
    const value = firstValueFrom(result);
    TestBed.tick();
    return value;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('admits the diary owner and sends viewers or closed sessions back to the diary', async () => {
    const context = TestBed.inject(MapContext);
    context.sessionState.set('open');
    expect(await check()).toBe(true);

    context.role.set('viewer');
    const viewer = await check();
    expect(viewer).toBeInstanceOf(UrlTree);
    expect(String(viewer)).toBe('/');

    context.role.set('owner');
    context.sessionState.set('closed');
    expect(String(await check())).toBe('/');
  });
});
