import { isValidPincode } from '../utils/india';

interface PinInfo {
  city: string;
  state: string;
  metro?: boolean;
}

/** Quick lookup for common PIN prefixes; unlisted valid PINs fall back to their postal region. */
const PIN_PREFIXES: Record<string, PinInfo> = {
  '110': { city: 'New Delhi', state: 'Delhi', metro: true },
  '400': { city: 'Mumbai', state: 'Maharashtra', metro: true },
  '410': { city: 'Navi Mumbai', state: 'Maharashtra', metro: true },
  '411': { city: 'Pune', state: 'Maharashtra', metro: true },
  '560': { city: 'Bengaluru', state: 'Karnataka', metro: true },
  '600': { city: 'Chennai', state: 'Tamil Nadu', metro: true },
  '500': { city: 'Hyderabad', state: 'Telangana', metro: true },
  '700': { city: 'Kolkata', state: 'West Bengal', metro: true },
  '380': { city: 'Ahmedabad', state: 'Gujarat', metro: true },
  '302': { city: 'Jaipur', state: 'Rajasthan', metro: true },
  '226': { city: 'Lucknow', state: 'Uttar Pradesh', metro: true },
  '160': { city: 'Chandigarh', state: 'Chandigarh', metro: true },
  '682': { city: 'Kochi', state: 'Kerala', metro: true },
  '641': { city: 'Coimbatore', state: 'Tamil Nadu', metro: true },
  '625': { city: 'Madurai', state: 'Tamil Nadu' },
  '620': { city: 'Tiruchirappalli', state: 'Tamil Nadu' },
  '605': { city: 'Puducherry', state: 'Puducherry' },
  '695': { city: 'Thiruvananthapuram', state: 'Kerala' },
  '673': { city: 'Kozhikode', state: 'Kerala' },
  '530': { city: 'Visakhapatnam', state: 'Andhra Pradesh' },
  '520': { city: 'Vijayawada', state: 'Andhra Pradesh' },
  '440': { city: 'Nagpur', state: 'Maharashtra' },
  '422': { city: 'Nashik', state: 'Maharashtra' },
  '452': { city: 'Indore', state: 'Madhya Pradesh' },
  '462': { city: 'Bhopal', state: 'Madhya Pradesh' },
  '492': { city: 'Raipur', state: 'Chhattisgarh' },
  '403': { city: 'Panaji', state: 'Goa' },
  '751': { city: 'Bhubaneswar', state: 'Odisha' },
  '800': { city: 'Patna', state: 'Bihar' },
  '834': { city: 'Ranchi', state: 'Jharkhand' },
  '781': { city: 'Guwahati', state: 'Assam' },
  '248': { city: 'Dehradun', state: 'Uttarakhand' },
  '144': { city: 'Jalandhar', state: 'Punjab' },
  '141': { city: 'Ludhiana', state: 'Punjab' },
  '134': { city: 'Panchkula', state: 'Haryana' },
  '171': { city: 'Shimla', state: 'Himachal Pradesh' },
  '180': { city: 'Jammu', state: 'Jammu and Kashmir' },
  '190': { city: 'Srinagar', state: 'Jammu and Kashmir' },
  '737': { city: 'Gangtok', state: 'Sikkim' },
  '795': { city: 'Imphal', state: 'Manipur' },
  '793': { city: 'Shillong', state: 'Meghalaya' },
  '796': { city: 'Aizawl', state: 'Mizoram' },
  '797': { city: 'Kohima', state: 'Nagaland' },
  '799': { city: 'Agartala', state: 'Tripura' },
  '791': { city: 'Itanagar', state: 'Arunachal Pradesh' },
};

/** First-digit fallback for valid PINs that are not in the table above. */
const REGION_FALLBACK: Record<string, PinInfo> = {
  '1': { city: 'North India', state: 'Delhi' },
  '2': { city: 'Uttar Pradesh', state: 'Uttar Pradesh' },
  '3': { city: 'Rajasthan', state: 'Rajasthan' },
  '4': { city: 'Maharashtra', state: 'Maharashtra' },
  '5': { city: 'Deccan', state: 'Telangana' },
  '6': { city: 'Tamil Nadu', state: 'Tamil Nadu' },
  '7': { city: 'East India', state: 'West Bengal' },
  '8': { city: 'Bihar', state: 'Bihar' },
};

export interface Serviceability {
  pincode: string;
  serviceable: boolean;
  city: string | null;
  state: string | null;
  codAvailable: boolean;
  eta: { standard: string; express: string } | null;
  estimatedDays: { standard: [number, number]; express: [number, number] } | null;
  message: string;
}

export function checkServiceability(rawPincode: string): Serviceability {
  const pincode = rawPincode.trim();
  if (!isValidPincode(pincode)) {
    return {
      pincode,
      serviceable: false,
      city: null,
      state: null,
      codAvailable: false,
      eta: null,
      estimatedDays: null,
      message: 'Enter a valid 6-digit Indian PIN code.',
    };
  }
  const info = PIN_PREFIXES[pincode.slice(0, 3)] ?? REGION_FALLBACK[pincode[0]];
  if (!info) {
    // First digits outside the postal regions we serve (e.g. 9xxxxx) are not deliverable.
    return {
      pincode,
      serviceable: false,
      city: null,
      state: null,
      codAvailable: false,
      eta: null,
      estimatedDays: null,
      message: 'Sorry, we do not deliver to this PIN code yet.',
    };
  }
  const metro = Boolean((PIN_PREFIXES[pincode.slice(0, 3)] ?? {}).metro);
  const estimatedDays = metro
    ? { standard: [2, 4] as [number, number], express: [1, 2] as [number, number] }
    : { standard: [4, 7] as [number, number], express: [2, 4] as [number, number] };
  return {
    pincode,
    serviceable: true,
    city: info.city,
    state: info.state,
    codAvailable: true,
    eta: {
      standard: `${estimatedDays.standard[0]}–${estimatedDays.standard[1]} business days`,
      express: `${estimatedDays.express[0]}–${estimatedDays.express[1]} business days`,
    },
    estimatedDays,
    message: `Delivery available to ${info.city}, ${info.state}.`,
  };
}

/** Adds business days (Mon–Sat) to a date. */
export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from);
  let added = 0;
  while (added < days) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) added++;
  }
  return d;
}
