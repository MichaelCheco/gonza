import { useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MIN_PASSWORD_LENGTH, validateEmail, validateNewPassword } from '@/lib/auth-validation';
import { useAuth } from '@/providers/auth-provider';

export default function AuthScreen() {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const { status, message, signInWithEmail, signUpWithEmail, clearAuthMessage } = useAuth();
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [creatingAccount, setCreatingAccount] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [validationMessage, setValidationMessage] = useState<string | null>(null);

    const checkingAccess = status === 'checkingAccess';
    const busy = submitting || checkingAccess;
    const hasCredentials = email.trim().length > 0 && password.length > 0;
    const hasProfileDetails = !creatingAccount || (firstName.trim().length > 0 && lastName.trim().length > 0);
    const hasPasswordConfirmation = !creatingAccount || confirmPassword.length > 0;
    const formReady = hasCredentials && hasProfileDetails && hasPasswordConfirmation;
    const canSubmit = formReady && !busy;
    const visibleMessage = validationMessage ?? message;
    // iOS repeatedly refreshes its strong-password UI for a controlled
    // `newPassword` field, which makes the keyboard and form flicker.
    const passwordContentType = creatingAccount && Platform.OS === 'ios'
        ? 'oneTimeCode'
        : creatingAccount
            ? 'newPassword'
            : 'password';

    const handleProfileDetailChange = (setter: (value: string) => void, value: string) => {
        setter(value);
        setValidationMessage(null);
        if (message) clearAuthMessage();
    };

    const handleEmailChange = (value: string) => {
        setEmail(value);
        setValidationMessage(null);
        if (message) clearAuthMessage();
    };

    const handlePasswordChange = (value: string) => {
        setPassword(value);
        setValidationMessage(null);
        if (message) clearAuthMessage();
    };

    const handleConfirmPasswordChange = (value: string) => {
        setConfirmPassword(value);
        setValidationMessage(null);
        if (message) clearAuthMessage();
    };

    const handleSubmit = async () => {
        if (!canSubmit) return;

        const emailError = validateEmail(email);
        if (emailError) {
            setValidationMessage(emailError);
            return;
        }

        if (creatingAccount) {
            const passwordError = validateNewPassword(password);
            if (passwordError) {
                setValidationMessage(passwordError);
                return;
            }

            if (password !== confirmPassword) {
                setValidationMessage('Passwords do not match.');
                return;
            }
        }

        setSubmitting(true);
        if (creatingAccount) {
            await signUpWithEmail(email, password, firstName, lastName);
        } else {
            await signInWithEmail(email, password);
        }
        setSubmitting(false);
    };

    const toggleMode = () => {
        setCreatingAccount((current) => !current);
        setConfirmPassword('');
        setValidationMessage(null);
        if (message) clearAuthMessage();
    };

    return (
        <ThemedView style={styles.container}>
            <SafeAreaView style={styles.safeArea}>
                <KeyboardAvoidingView
                    style={styles.keyboardView}
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                >
                    <ScrollView
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={[
                            styles.scrollContent,
                            { paddingBottom: Math.max(insets.bottom, Spacing.four) },
                        ]}
                    >
                        <View style={styles.content}>
                            <View style={styles.header}>
                                <ThemedText style={styles.title}>Gonza Boxing</ThemedText>
                                <ThemedText themeColor="textSecondary" style={styles.subtitle}>
                                    {creatingAccount
                                        ? 'Create your account to book classes and manage your schedule.'
                                        : 'Sign in to book classes and manage your schedule.'}
                                </ThemedText>
                            </View>

                            <View style={styles.form}>
                                {creatingAccount && (
                                    <View style={styles.nameRow}>
                                        <View style={[styles.inputContainer, styles.nameField]}>
                                            <ThemedText style={styles.label}>First name</ThemedText>
                                            <TextInput
                                                style={[styles.input, { borderColor: theme.surface, color: theme.text, backgroundColor: theme.backgroundElement }]}
                                                onChangeText={(value) => handleProfileDetailChange(setFirstName, value)}
                                                value={firstName}
                                                placeholder="First name"
                                                placeholderTextColor={theme.textSecondary}
                                                autoCapitalize="words"
                                                autoCorrect={false}
                                                textContentType="givenName"
                                                editable={!busy}
                                                returnKeyType="next"
                                            />
                                        </View>

                                        <View style={[styles.inputContainer, styles.nameField]}>
                                            <ThemedText style={styles.label}>Last name</ThemedText>
                                            <TextInput
                                                style={[styles.input, { borderColor: theme.surface, color: theme.text, backgroundColor: theme.backgroundElement }]}
                                                onChangeText={(value) => handleProfileDetailChange(setLastName, value)}
                                                value={lastName}
                                                placeholder="Last name"
                                                placeholderTextColor={theme.textSecondary}
                                                autoCapitalize="words"
                                                autoCorrect={false}
                                                textContentType="familyName"
                                                editable={!busy}
                                                returnKeyType="next"
                                            />
                                        </View>
                                    </View>
                                )}

                                <View style={styles.inputContainer}>
                                    <ThemedText style={styles.label}>Email</ThemedText>
                                    <TextInput
                                        style={[styles.input, { borderColor: theme.surface, color: theme.text, backgroundColor: theme.backgroundElement }]}
                                        onChangeText={handleEmailChange}
                                        value={email}
                                        placeholder="you@example.com"
                                        placeholderTextColor={theme.textSecondary}
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        keyboardType="email-address"
                                        textContentType="username"
                                        editable={!busy}
                                        returnKeyType="next"
                                    />
                                </View>

                                <View style={styles.inputContainer}>
                                    <ThemedText style={styles.label}>Password</ThemedText>
                                    <TextInput
                                        style={[styles.input, { borderColor: theme.surface, color: theme.text, backgroundColor: theme.backgroundElement }]}
                                        onChangeText={handlePasswordChange}
                                        value={password}
                                        placeholder="Password"
                                        placeholderTextColor={theme.textSecondary}
                                        secureTextEntry
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        textContentType={passwordContentType}
                                        editable={!busy}
                                        returnKeyType={creatingAccount ? 'next' : 'go'}
                                        onSubmitEditing={creatingAccount ? undefined : handleSubmit}
                                    />
                                    {creatingAccount && (
                                        <ThemedText themeColor="textSecondary" style={styles.inputHint}>
                                            Use at least {MIN_PASSWORD_LENGTH} characters.
                                        </ThemedText>
                                    )}
                                </View>

                                {creatingAccount && (
                                    <View style={styles.inputContainer}>
                                        <ThemedText style={styles.label}>Confirm password</ThemedText>
                                        <TextInput
                                            style={[styles.input, { borderColor: theme.surface, color: theme.text, backgroundColor: theme.backgroundElement }]}
                                            onChangeText={handleConfirmPasswordChange}
                                            value={confirmPassword}
                                            placeholder="Confirm password"
                                            placeholderTextColor={theme.textSecondary}
                                            secureTextEntry
                                            autoCapitalize="none"
                                            autoCorrect={false}
                                            textContentType={Platform.OS === 'ios' ? 'oneTimeCode' : 'newPassword'}
                                            editable={!busy}
                                            returnKeyType="go"
                                            onSubmitEditing={handleSubmit}
                                        />
                                    </View>
                                )}

                                {visibleMessage && (
                                    <View style={[styles.messageBox, { backgroundColor: theme.backgroundElement, borderColor: theme.surface }]}>
                                        <ThemedText style={[styles.messageText, { color: validationMessage || status === 'unauthorized' ? theme.warning : theme.primary }]}>
                                            {visibleMessage}
                                        </ThemedText>
                                    </View>
                                )}

                                {checkingAccess && (
                                    <ThemedText themeColor="textSecondary" style={styles.statusText}>
                                        Getting your account ready...
                                    </ThemedText>
                                )}

                                <TouchableOpacity
                                    style={[
                                        styles.button,
                                        { backgroundColor: formReady ? theme.primary : theme.backgroundSelected },
                                    ]}
                                    disabled={!canSubmit}
                                    onPress={handleSubmit}
                                    activeOpacity={0.8}
                                >
                                    {busy ? (
                                        <ActivityIndicator size="small" color={formReady ? theme.onPrimary : theme.textSecondary} />
                                    ) : (
                                        <ThemedText style={[styles.buttonText, { color: formReady ? theme.onPrimary : theme.textSecondary }]}>
                                            {creatingAccount ? 'Create Account' : 'Sign In'}
                                        </ThemedText>
                                    )}
                                </TouchableOpacity>

                                <TouchableOpacity
                                    disabled={busy}
                                    onPress={toggleMode}
                                    activeOpacity={0.7}
                                    style={styles.modeButton}
                                >
                                    <ThemedText style={[styles.modeButtonText, { color: theme.primary }]}>
                                        {creatingAccount ? 'Already have an account? Sign in' : 'New member? Create an account'}
                                    </ThemedText>
                                </TouchableOpacity>
                            </View>

                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </ThemedView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    safeArea: { flex: 1 },
    keyboardView: { flex: 1 },
    scrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingHorizontal: Spacing.four,
        paddingTop: Spacing.four,
    },
    content: {
        width: '100%',
        maxWidth: 420,
        alignSelf: 'center',
    },
    header: {
        marginBottom: Spacing.four,
    },
    title: { fontSize: 32, lineHeight: 40, fontWeight: '800', marginBottom: Spacing.one },
    subtitle: { fontSize: 16, lineHeight: 22 },
    form: { gap: Spacing.three },
    nameRow: { flexDirection: 'row', gap: Spacing.two },
    nameField: { flex: 1 },
    inputContainer: { gap: Spacing.one },
    label: { fontSize: 13, fontWeight: '600' },
    inputHint: { fontSize: 12, lineHeight: 17 },
    input: { borderWidth: 1, borderRadius: Spacing.two, padding: 14, fontSize: 15 },
    messageBox: { borderWidth: 1, borderRadius: Spacing.two, padding: 12 },
    messageText: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
    statusText: { fontSize: 13, textAlign: 'center' },
    button: { minHeight: 48, borderRadius: Spacing.two, alignItems: 'center', justifyContent: 'center' },
    buttonText: { fontWeight: '700', fontSize: 16 },
    modeButton: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
    modeButtonText: { fontWeight: '700', fontSize: 14 },
});
