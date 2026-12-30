import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { FormPage } from '@/components/common/FormPage';
import { Notice } from '@/components/common/Notice';
import { RegisterForm } from '@/components/login/RegisterForm';
import { Text } from '@/components/ui/text';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useLogin } from '@/hooks/useLogin';
import { GRADIENT } from '@/lib/theme';

const TOP_OF_SCREEN = 0.34;
const FORM_OVERLAP = 20;
const PIN_SIZE = 84;
const LOGO_WIDTH = 230;
const LOGO_RATIO = 794 / 140;

export default function LoginScreen() {
  const login = useLogin();
  const { height } = useWindowDimensions();
  const bottomInset = useBottomInset();

  return (
    <FormPage>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
        <LinearGradient
          colors={GRADIENT.splash}
          style={{
            height: height * TOP_OF_SCREEN + FORM_OVERLAP,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            paddingBottom: FORM_OVERLAP,
          }}
        >
          <Image
            source={require('@/assets/images/splash-icon.png')}
            style={{ width: PIN_SIZE, height: PIN_SIZE }}
            contentFit="contain"
            accessible={false}
          />
          <View className="rounded-xl bg-white px-4 py-2.5">
            <Image
              source={require('@/assets/images/company-logo.png')}
              style={{ width: LOGO_WIDTH, aspectRatio: LOGO_RATIO }}
              contentFit="contain"
              accessibilityLabel="Committed Cargo Care Limited"
            />
          </View>
        </LinearGradient>
        <View
          className="flex-1 rounded-t-[20px] bg-card px-5 pt-5"
          style={{ marginTop: -FORM_OVERLAP, paddingBottom: bottomInset + 12 }}
        >
          <View className="w-full max-w-sm flex-1 gap-4 self-center">
            <View>
              <Text role="heading" className="text-xl font-bold">
                EagleView Field
              </Text>
              <Text className="text-[13px] text-muted-foreground">You sign in only once on this phone</Text>
            </View>
            {login.error !== '' && <Notice tone="error">{login.error}</Notice>}
            <RegisterForm login={login} />
          </View>
        </View>
      </ScrollView>
    </FormPage>
  );
}
