import cities from '../../backend/config/cities.json';

export const listedCities = cities;
export const cityOptions = listedCities.map(city => ({ value: city, label: city }));
