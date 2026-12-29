// Test-only synthetic matrix profiles. No physical device characteristics.
// Compile with the MIT-licensed Little CMS 2.20 and run in the fixture directory.
#include <lcms2.h>
#include <stdio.h>
int main(void){
  cmsCIExyY white={.3127,.329,1};
  cmsCIExyYTRIPLE primaries={{.56,.34,1},{.32,.56,1},{.17,.12,1}};
  cmsToneCurve *gamma=cmsBuildGamma(NULL,2.2), *curves[]={gamma,gamma,gamma};
  cmsHPROFILE device=cmsCreateRGBProfile(&white,&primaries,curves);
  cmsMLU *desc=cmsMLUalloc(NULL,1);
  cmsMLUsetASCII(desc,"en","US","QA synthetic RGB - no physical device");
  cmsWriteTag(device,cmsSigProfileDescriptionTag,desc);
  cmsSetProfileVersion(device,4.3);
  cmsSetDeviceClass(device,cmsSigOutputClass);
  if(!cmsSaveProfileToFile(device,"synthetic-proof.icc"))return 1;
  cmsCloseProfile(device);
  device=cmsOpenProfileFromFile("synthetic-proof.icc","r");
  cmsHPROFILE srgb=cmsCreate_sRGBProfile();
  cmsHTRANSFORM tr=cmsCreateProofingTransform(srgb,TYPE_RGB_8,srgb,TYPE_RGB_8,device,1,1,cmsFLAGS_SOFTPROOFING);
  if(!tr)return 2;
  unsigned char pixels[]={0,0,0,128,128,128,255,255,255,255,0,0,0,255,0,0,0,255,184,119,84};
  cmsDoTransform(tr,pixels,pixels,sizeof(pixels)/3);
  for(unsigned i=0;i<sizeof(pixels);i++)printf("%d,",pixels[i]);
  cmsDeleteTransform(tr);
  cmsSetDeviceClass(device,cmsSigInputClass);
  cmsSaveProfileToFile(device,"synthetic-input.icc");
  cmsCloseProfile(device);cmsCloseProfile(srgb);cmsMLUfree(desc);cmsFreeToneCurve(gamma);
}
