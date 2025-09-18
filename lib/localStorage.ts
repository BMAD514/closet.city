/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { UserProfile } from '../types';

const USER_PROFILE_KEY = 'closet.city_user_profile';

export const saveUserProfile = (profile: UserProfile): void => {
  try {
    const serializedProfile = JSON.stringify(profile);
    localStorage.setItem(USER_PROFILE_KEY, serializedProfile);
  } catch (error) {
    console.error("Could not save user profile to localStorage", error);
  }
};

export const loadUserProfile = (): UserProfile | null => {
  try {
    const serializedProfile = localStorage.getItem(USER_PROFILE_KEY);
    if (serializedProfile === null) {
      return null;
    }
    // Add basic validation to prevent loading malformed data
    const profile = JSON.parse(serializedProfile);
    if (profile && typeof profile === 'object' && 'modelImageUrl' in profile) {
        return profile as UserProfile;
    }
    return null;
  } catch (error) {
    console.error("Could not load/parse user profile from localStorage", error);
    // If parsing fails, clear the corrupted data
    clearUserProfile();
    return null;
  }
};

export const clearUserProfile = (): void => {
  try {
    localStorage.removeItem(USER_PROFILE_KEY);
  } catch (error) {
    console.error("Could not clear user profile from localStorage", error);
  }
};
