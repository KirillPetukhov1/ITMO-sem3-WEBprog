import { EMPTY, catchError, filter, from, repeat } from 'rxjs'
import { fromFetch } from 'rxjs/fetch'

const CHECK_INTERVAL = 5000

export function watchStudentsVersion(search, onVersion) {
  const request = fromFetch('/students/version?' + search, {
    cache: 'no-store',
    redirect: 'error',
    selector(response) {
      return response.ok ? from(response.json()) : EMPTY
    },
  })

  const subscription = request
    .pipe(
      catchError(() => EMPTY),
      repeat({ delay: CHECK_INTERVAL }),
      filter((result) => Object.hasOwn(result, 'version')),
    )
    .subscribe((result) => onVersion(result.version))

  return () => subscription.unsubscribe()
}
