export default defineNuxtRouteMiddleware(() => {
  const { loggedIn, user } = useUserSession()
  if (!loggedIn.value) return navigateTo('/')
  if (!user.value?.username) return navigateTo('/pseudo')
})
