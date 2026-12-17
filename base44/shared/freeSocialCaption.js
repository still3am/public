// Exact, reviewed phrases only. Arbitrary captions still go through moderation.
export const FREE_SOCIAL_CAPTIONS=Object.freeze(['On repeat','Current mood','Tonight’s soundtrack','A favorite']);
export const isFreeSocialCaption=value=>FREE_SOCIAL_CAPTIONS.includes(value);
