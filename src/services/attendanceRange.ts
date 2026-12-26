import { request } from '@umijs/max';

export type Point = { latitude: number; longitude: number };
export type Site = Point & {
  name: string;
  address: string;
  enabled: boolean;
  radius: number;
};
export type RangeConfig = {
  enabled: boolean;
  sites: Site[];
  version: number;
  updatedBy?: string;
  effectiveAt?: string;
};
const url = '/api/oa/attendance/range';
export const readRange = () =>
  request<API.ApiResponse<RangeConfig>>(url, { skipErrorHandler: true });
export const saveRange = ({ sites, enabled, version }: RangeConfig) =>
  request<API.ApiResponse<RangeConfig>>(url, {
    method: 'PUT',
    data: { sites, enabled, version },
    skipErrorHandler: true,
  });
export const previewRange = (
  { latitude, longitude }: Point,
  forTime?: string,
) =>
  request<API.ApiResponse<ManagementAPI.RangeResult>>(url + '/preview', {
    method: 'POST',
    data: { latitude, longitude },
    params: { forTime },
    skipErrorHandler: true,
  });
export function currentLocation() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('当前浏览器不支持定位'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      (e) =>
        reject(
          new Error(
            e.code === 1 ? '请开启定位权限后重试' : '未获取位置，请重新定位',
          ),
        ),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  });
}
