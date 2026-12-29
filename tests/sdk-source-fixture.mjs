// Tests that load the real SDK facade from a data URL need the real pure
// helpers too. Only the network client and explicit test-specific dependencies
// are mocked; authorization, request budgeting and validation remain production code.
const modules={BANNER_PRESETS:'bannerPresets',savePresetBanner:'bannerPresets',entityRows:'entityRows',createNativeReadGuard:'nativeReadGuard',createTrackAudienceResolver:'trackAudience',readAllPages:'readPages',followWrite:'followActions',loungeAction:'adminLounge',saveTimedLyrics:'saveTimedLyrics'};
export function sdkFixtureImports(exclude=[]){
 return Object.entries(modules).filter(([name])=>!exclude.includes(name)).map(([name,file])=>'import {'+name+'} from '+JSON.stringify(new URL('../src/lib/'+file+'.js',import.meta.url).href)+';').join('\n');
}
