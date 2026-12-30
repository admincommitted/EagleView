import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { FormPage } from '@/components/common/FormPage';
import { Notice } from '@/components/common/Notice';
import { CodeForm } from '@/components/login/CodeForm';
import { CredentialsForm } from '@/components/login/CredentialsForm';
import { Text } from '@/components/ui/text';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useLogin } from '@/hooks/useLogin';

// The picture is 4:3. Its top 80% shows, the rest is cut off behind the form (a generator's watermark sits there).
const PICTURE_HEIGHT_OF_WIDTH = 0.6;
const MAX_PICTURE_OF_SCREEN = 0.4;
const FORM_OVERLAP = 20;
const LOGO_RATIO = 794 / 140;

export default function LoginScreen() {
  const login = useLogin();
  const { width, height } = useWindowDimensions();
  const bottomInset = useBottomInset();
  const pictureHeight = Math.min(width * PICTURE_HEIGHT_OF_WIDTH, height * MAX_PICTURE_OF_SCREEN) + FORM_OVERLAP;

  return (
    <FormPage>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
        <Image
          source={require('@/assets/images/login-bg.webp')}
          style={{ width: '100%', height: pictureHeight }}
          contentFit="cover"
          contentPosition="top"
          accessible={false}
        />
        <View
          className="flex-1 rounded-t-[20px] bg-card px-5 pt-5"
          style={{ marginTop: -FORM_OVERLAP, paddingBottom: bottomInset + 12 }}
        >
          <View className="w-full max-w-sm flex-1 gap-4 self-center">
            <View>
              <Text role="heading" className="text-xl font-bold">
                {login.codeSentTo ? 'Check your e-mail' : 'Help Desk'}
              </Text>
              <Text className="text-[13px] text-muted-foreground">
                {login.codeSentTo
                  ? `We sent a 6-digit code to ${login.codeSentTo}. It works for 10 minutes.`
                  : 'Sign in with your EagleView account'}
              </Text>
            </View>
            {login.notice && <Notice tone={login.notice.tone}>{login.notice.text}</Notice>}
            {login.codeSentTo ? <CodeForm login={login} /> : <CredentialsForm login={login} />}
            <View className="mt-auto self-center pt-4 dark:rounded-md dark:bg-white dark:p-2">
              <Image
                source={require('@/assets/images/company-logo.png')}
                style={{ width: 230, aspectRatio: LOGO_RATIO }}
                contentFit="contain"
                accessibilityLabel="Committed Cargo Care Limited"
              />
            </View>
          </View>
        </View>
      </ScrollView>
    </FormPage>
  );
}
